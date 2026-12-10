import { NextRequest } from "next/server";
import { createAppointment, upsertPerson } from "@/lib/server/booking";
import { adminDb } from "@/lib/server/firebase-admin";
import { badRequest, clientIp, guard, json, rateLimit } from "@/lib/server/http";
import { writeAudit } from "@/lib/server/audit";
import { notifyAppointment } from "@/lib/server/mail";
import { getCalendarBySlug } from "@/lib/server/settings";
import { publicBookingSchema } from "@/lib/validation";
import type { AppointmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return guard(async () => {
    rateLimit(`book:${clientIp(req)}`, 8, 10 * 60_000);
    const body = publicBookingSchema.parse(await req.json().catch(() => ({})));
    if (body.website) return json({ ok: true }); // Honeypot: Bots bekommen eine Scheinantwort

    const cal = await getCalendarBySlug(body.k);
    const snap = await adminDb().doc(`appointmentTypes/${body.typeId}`).get();
    const type = snap.exists ? (snap.data() as Omit<AppointmentType, "id">) : null;
    if (!type || !type.active || !type.publicBookable || (type.calendarId && type.calendarId !== cal.id)) {
      throw badRequest("Terminart nicht verfügbar.");
    }

    const appt = await createAppointment({
      calendarId: cal.id,
      typeId: snap.id,
      typeName: type.name,
      startMs: body.startMs,
      durationMin: type.durationMin,
      status: "gebucht",
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
      email: body.email.toLowerCase(),
      reason: body.reason,
      source: "public",
    });

    const personId = await upsertPerson(appt).catch(() => null);
    if (personId) await adminDb().doc(`appointments/${appt.id}`).update({ personId });
    await writeAudit("öffentlich", "termin.gebucht", "appointment", appt.id, { calendarId: cal.id, startMs: appt.startMs });
    const mail = await notifyAppointment("confirmation", appt, cal.slug);

    return json({
      ok: true,
      id: appt.id,
      token: appt.cancelToken,
      startMs: appt.startMs,
      endMs: appt.endMs,
      typeName: appt.typeName,
      mail: { sent: mail.sent },
    }, 201);
  });
}

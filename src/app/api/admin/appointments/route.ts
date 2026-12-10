import { NextRequest } from "next/server";
import { newToken } from "@/lib/ids";
import { seriesStarts } from "@/lib/series";
import { requireAdmin } from "@/lib/server/auth";
import { writeAudit } from "@/lib/server/audit";
import { createAppointment, upsertPerson } from "@/lib/server/booking";
import { adminDb } from "@/lib/server/firebase-admin";
import { HttpError, badRequest, guard, json } from "@/lib/server/http";
import { notifyAppointment } from "@/lib/server/mail";
import { getAvailability, getCalendar } from "@/lib/server/settings";
import type { Appointment, AppointmentType } from "@/lib/types";
import { adminCreateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const b = adminCreateSchema.parse(await req.json().catch(() => ({})));
    const cal = await getCalendar(b.calendarId);
    const cfg = await getAvailability(cal.id);

    let typeName = b.typeName;
    if (b.typeId) {
      const t = await adminDb().doc(`appointmentTypes/${b.typeId}`).get();
      if (t.exists && !typeName) typeName = (t.data() as AppointmentType).name;
    }
    if (!b.title && !b.firstName && !b.lastName && !typeName) throw badRequest("Bitte Titel, Name oder Terminart angeben.");

    let personId = b.personId;
    if (!personId && b.email && (b.firstName || b.lastName)) personId = await upsertPerson({ firstName: b.firstName, lastName: b.lastName, phone: b.phone, email: b.email }).catch(() => null);

    const starts = b.repeat ? seriesStarts(b.startMs, b.repeat.every, b.repeat.count, cfg.timezone) : [b.startMs];
    const seriesId = b.repeat ? newToken(12) : null;
    const created: Appointment[] = [];
    const failed: { startMs: number; error: string }[] = [];
    for (const startMs of starts) {
      try {
        created.push(
          await createAppointment({
            calendarId: cal.id, typeId: b.typeId, typeName, title: b.title, startMs, durationMin: b.durationMin, status: b.status,
            firstName: b.firstName, lastName: b.lastName, phone: b.phone, email: b.email.toLowerCase(), reason: b.reason, notes: b.notes,
            personId, source: "admin", seriesId,
          }),
        );
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        failed.push({ startMs, error: e.message });
      }
    }
    if (created.length === 0) throw new HttpError(409, failed[0]?.error ?? "Termin konnte nicht angelegt werden.", "CONFLICT");

    for (const a of created) await writeAudit(admin.email ?? admin.uid, "termin.erstellt", "appointment", a.id, { startMs: a.startMs, seriesId });
    let mail = { sent: false as boolean, skipped: "nicht angefordert" as string | undefined };
    if (b.sendMail && b.email) mail = await notifyAppointment("confirmation", created[0], cal.slug);
    return json({ appointments: created, failed, mail }, 201);
  });
}

import { NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebase-admin";
import { badRequest, clientIp, guard, json, rateLimit } from "@/lib/server/http";
import { getCalendarBySlug } from "@/lib/server/settings";
import { waitlistSchema } from "@/lib/validation";
import type { AppointmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return guard(async () => {
    rateLimit(`wl:${clientIp(req)}`, 5, 10 * 60_000);
    const body = waitlistSchema.parse(await req.json().catch(() => ({})));
    if (body.website) return json({ ok: true });
    const cal = await getCalendarBySlug(body.k);
    const snap = await adminDb().doc(`appointmentTypes/${body.typeId}`).get();
    const type = snap.exists ? (snap.data() as Omit<AppointmentType, "id">) : null;
    if (!type || !type.active || !type.publicBookable) throw badRequest("Terminart nicht verfügbar.");
    await adminDb().collection("waitlist").add({
      calendarId: cal.id,
      typeId: snap.id,
      typeName: type.name,
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
      email: body.email.toLowerCase(),
      preferredDate: body.preferredDate,
      note: body.note,
      status: "offen",
      createdAt: Date.now(),
    });
    return json({ ok: true }, 201);
  });
}

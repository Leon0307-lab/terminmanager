import { NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebase-admin";
import { slotsFor } from "@/lib/server/booking";
import { badRequest, clientIp, guard, json, rateLimit } from "@/lib/server/http";
import { getCalendarBySlug } from "@/lib/server/settings";
import { isValidDate } from "@/lib/time";
import type { AppointmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return guard(async () => {
    rateLimit(`slots:${clientIp(req)}`, 120, 60_000);
    const p = req.nextUrl.searchParams;
    const date = p.get("date") ?? "";
    const typeId = p.get("typeId") ?? "";
    if (!isValidDate(date)) throw badRequest("Datum ungültig.");
    const cal = await getCalendarBySlug(p.get("k") ?? "");
    const snap = await adminDb().doc(`appointmentTypes/${typeId}`).get();
    const type = snap.exists ? (snap.data() as Omit<AppointmentType, "id">) : null;
    if (!type || !type.active || !type.publicBookable || (type.calendarId && type.calendarId !== cal.id)) {
      throw badRequest("Terminart nicht verfügbar.");
    }
    const slots = await slotsFor(cal, date, type.durationMin);
    return json({ date, durationMin: type.durationMin, slots });
  });
}

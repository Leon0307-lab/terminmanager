import { NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebase-admin";
import { guard, json, rateLimit, clientIp } from "@/lib/server/http";
import { getAvailability, getBusiness, getCalendarBySlug } from "@/lib/server/settings";
import type { AppointmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return guard(async () => {
    rateLimit(`cfg:${clientIp(req)}`, 60, 60_000);
    const k = req.nextUrl.searchParams.get("k") ?? "";
    const cal = await getCalendarBySlug(k);
    const [cfg, business, typesSnap] = await Promise.all([
      getAvailability(cal.id),
      getBusiness(),
      adminDb().collection("appointmentTypes").where("active", "==", true).get(),
    ]);
    const types = typesSnap.docs
      .map((d) => ({ ...(d.data() as Omit<AppointmentType, "id">), id: d.id }))
      .filter((t) => t.publicBookable && (t.calendarId === null || t.calendarId === cal.id))
      .map((t) => ({ id: t.id, name: t.name, durationMin: t.durationMin, description: t.description, color: t.color }))
      .sort((a, b) => a.durationMin - b.durationMin);
    return json({
      calendar: { name: cal.name },
      business: { name: business.businessName, address: business.address, phone: business.phone },
      types,
      maxAdvanceDays: cfg.maxAdvanceDays,
      timezone: cfg.timezone,
    });
  });
}

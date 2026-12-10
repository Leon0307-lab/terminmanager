import { NextRequest } from "next/server";
import { buildIcs } from "@/lib/ics";
import { tokenMatches } from "@/lib/server/booking";
import { adminDb } from "@/lib/server/firebase-admin";
import { clientIp, guard, notFound, rateLimit } from "@/lib/server/http";
import { getBusiness } from "@/lib/server/settings";
import type { Appointment, CalendarDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Kalender-Abo (ICS). Geheimer Link: /api/export/ics?k=<icsToken>[&calendarId=...] */
export async function GET(req: NextRequest) {
  return guard(async () => {
    rateLimit(`ics:${clientIp(req)}`, 30, 60_000);
    const business = await getBusiness();
    if (!business.icsToken || !tokenMatches(business.icsToken, req.nextUrl.searchParams.get("k"))) throw notFound();
    const calendarId = req.nextUrl.searchParams.get("calendarId");
    const db = adminDb();
    const [apptSnap, calSnap] = await Promise.all([
      db.collection("appointments").where("startMs", ">=", Date.now() - 60 * 86400000).orderBy("startMs").get(),
      db.collection("calendars").get(),
    ]);
    const calendars = Object.fromEntries(calSnap.docs.map((d) => [d.id, { ...(d.data() as Omit<CalendarDoc, "id">), id: d.id }]));
    const list = apptSnap.docs.map((d) => d.data() as Appointment).filter((a) => !calendarId || a.calendarId === calendarId);
    const name = calendarId && calendars[calendarId] ? `${business.businessName} – ${calendars[calendarId].name}` : business.businessName;
    return new Response(buildIcs(list, calendars, name, business.address), {
      headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" },
    });
  });
}

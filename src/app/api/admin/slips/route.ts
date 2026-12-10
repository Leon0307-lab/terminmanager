import { NextRequest } from "next/server";
import { buildSlipPdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/server/auth";
import { adminDb } from "@/lib/server/firebase-admin";
import { badRequest, guard, pdfResponse } from "@/lib/server/http";
import { pdfContext } from "@/lib/server/mail";
import { addDays, diffDays, isValidDate, zonedToUtcMs } from "@/lib/time";
import type { Appointment, CalendarDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Alle Terminzettel eines Zeitraums als eine PDF (je Termin ein Blatt mit QR-Code und Barcode). ?from=&to=[&calendarId=] */
export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAdmin(req);
    const p = req.nextUrl.searchParams;
    const from = p.get("from") ?? "";
    const to = p.get("to") ?? from;
    if (!isValidDate(from) || !isValidDate(to) || to < from) throw badRequest("Zeitraum ungültig.");
    if (diffDays(from, to) > 92) throw badRequest("Zeitraum zu groß (maximal 92 Tage).");
    const calendarId = p.get("calendarId");
    const pc = await pdfContext();
    const snap = await adminDb()
      .collection("appointments")
      .where("startMs", ">=", zonedToUtcMs(from, "00:00", pc.tz))
      .where("startMs", "<", zonedToUtcMs(addDays(to, 1), "00:00", pc.tz))
      .orderBy("startMs")
      .get();
    const list = snap.docs.map((d) => d.data() as Appointment).filter((a) => a.status !== "abgesagt" && (!calendarId || a.calendarId === calendarId));
    if (list.length === 0) throw badRequest("Keine Termine im gewählten Zeitraum.");
    if (list.length > 200) throw badRequest("Zu viele Termine für eine PDF (maximal 200).");
    const cals = await adminDb().collection("calendars").get();
    const calendars = Object.fromEntries(cals.docs.map((d) => [d.id, { ...(d.data() as Omit<CalendarDoc, "id">), id: d.id }]));
    return pdfResponse(await buildSlipPdf(list, { ...pc, calendars }), `Terminzettel-${from}_${to}.pdf`);
  });
}

import { NextRequest } from "next/server";
import { buildDayOverviewPdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/server/auth";
import { adminDb } from "@/lib/server/firebase-admin";
import { badRequest, guard, pdfResponse } from "@/lib/server/http";
import { pdfContext } from "@/lib/server/mail";
import { addDays, isValidDate, zonedToUtcMs } from "@/lib/time";
import type { Appointment } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Tagesübersicht als PDF. ?date=YYYY-MM-DD[&calendarId=...] */
export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAdmin(req);
    const date = req.nextUrl.searchParams.get("date") ?? "";
    const calendarId = req.nextUrl.searchParams.get("calendarId");
    if (!isValidDate(date)) throw badRequest("Datum ungültig.");
    const pc = await pdfContext();
    const from = zonedToUtcMs(date, "00:00", pc.tz);
    const to = zonedToUtcMs(addDays(date, 1), "00:00", pc.tz);
    const snap = await adminDb().collection("appointments").where("startMs", ">=", from).where("startMs", "<", to).orderBy("startMs").get();
    const list = snap.docs.map((d) => d.data() as Appointment).filter((a) => !calendarId || a.calendarId === calendarId);
    return pdfResponse(await buildDayOverviewPdf(date, list, pc), `Tagesuebersicht-${date}.pdf`);
  });
}

import { NextRequest } from "next/server";
import { isAppointmentId, normalizeAppointmentId } from "@/lib/ids";
import { buildSlipPdf } from "@/lib/pdf";
import { getAppointment, tokenMatches } from "@/lib/server/booking";
import { clientIp, guard, notFound, pdfResponse, rateLimit } from "@/lib/server/http";
import { pdfContext } from "@/lib/server/mail";
import { getCalendar } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    rateLimit(`pdf:${clientIp(req)}`, 30, 60_000);
    const id = normalizeAppointmentId((await ctx.params).id);
    if (!isAppointmentId(id)) throw notFound();
    const appt = await getAppointment(id).catch(() => null);
    if (!appt || !tokenMatches(appt.cancelToken, req.nextUrl.searchParams.get("t"))) throw notFound("Termin nicht gefunden oder Link ungültig.");
    const [pc, cal] = await Promise.all([pdfContext(), getCalendar(appt.calendarId).catch(() => null)]);
    const bytes = await buildSlipPdf([appt], { ...pc, calendars: cal ? { [cal.id]: cal } : undefined });
    return pdfResponse(bytes, `Terminbestaetigung-${appt.id}.pdf`);
  });
}

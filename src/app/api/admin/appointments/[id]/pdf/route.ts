import { NextRequest } from "next/server";
import { normalizeAppointmentId } from "@/lib/ids";
import { buildSlipPdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/server/auth";
import { getAppointment } from "@/lib/server/booking";
import { guard, pdfResponse } from "@/lib/server/http";
import { pdfContext } from "@/lib/server/mail";
import { getCalendar } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    await requireAdmin(req);
    const appt = await getAppointment(normalizeAppointmentId((await ctx.params).id));
    const [pc, cal] = await Promise.all([pdfContext(), getCalendar(appt.calendarId).catch(() => null)]);
    return pdfResponse(await buildSlipPdf([appt], { ...pc, calendars: cal ? { [cal.id]: cal } : undefined }), `Terminzettel-${appt.id}.pdf`);
  });
}

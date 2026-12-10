import { NextRequest } from "next/server";
import { buildBookingPosterPdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/server/auth";
import { badRequest, guard, pdfResponse } from "@/lib/server/http";
import { pdfContext } from "@/lib/server/mail";
import { getCalendar } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

/** Druckfertiger A4-Aushang mit dem persönlichen Buchungs-QR-Code. ?calendarId= */
export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAdmin(req);
    const cal = await getCalendar(req.nextUrl.searchParams.get("calendarId") ?? "");
    if (!cal.bookable) throw badRequest("Dieser Kalender ist nicht öffentlich buchbar.");
    const pc = await pdfContext();
    return pdfResponse(await buildBookingPosterPdf(`${pc.appUrl}/buchen?k=${cal.slug}`, cal.name, pc), `Buchungs-QR-${cal.name}.pdf`);
  });
}

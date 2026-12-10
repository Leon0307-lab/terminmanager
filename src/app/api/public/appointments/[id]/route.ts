import { NextRequest } from "next/server";
import { isAppointmentId, normalizeAppointmentId } from "@/lib/ids";
import { writeAudit } from "@/lib/server/audit";
import { getAppointment, tokenMatches, updateAppointment } from "@/lib/server/booking";
import { HttpError, clientIp, guard, json, notFound, rateLimit } from "@/lib/server/http";
import { notifyAppointment } from "@/lib/server/mail";
import { getBusiness, getCalendar } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

async function load(req: NextRequest, idRaw: string) {
  rateLimit(`pa:${clientIp(req)}`, 60, 60_000);
  const id = normalizeAppointmentId(idRaw);
  if (!isAppointmentId(id)) throw notFound("Termin nicht gefunden.");
  const appt = await getAppointment(id).catch(() => null);
  // Gleiche Antwort für "gibt es nicht" und "falscher Token", damit IDs nicht abgefragt werden können.
  if (!appt || !tokenMatches(appt.cancelToken, req.nextUrl.searchParams.get("t"))) throw notFound("Termin nicht gefunden oder Link ungültig.");
  return appt;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const appt = await load(req, (await ctx.params).id);
    const [business, cal] = await Promise.all([getBusiness(), getCalendar(appt.calendarId).catch(() => null)]);
    return json({
      id: appt.id,
      status: appt.status,
      startMs: appt.startMs,
      endMs: appt.endMs,
      durationMin: appt.durationMin,
      typeName: appt.typeName,
      firstName: appt.firstName,
      calendarName: cal?.name ?? "",
      bookingSlug: cal?.bookable ? cal.slug : null,
      business: { name: business.businessName, address: business.address, phone: business.phone },
      canCancel: appt.status === "gebucht" || appt.status === "bestaetigt",
    });
  });
}

/** Absage durch den Kunden über den geheimen Link. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const appt = await load(req, (await ctx.params).id);
    if (appt.status === "abgesagt") return json({ ok: true, status: "abgesagt" });
    if (appt.status === "erschienen" || appt.status === "abgeschlossen") throw new HttpError(409, "Dieser Termin hat bereits stattgefunden.", "CLOSED");
    if (appt.startMs < Date.now()) throw new HttpError(409, "Der Termin liegt in der Vergangenheit.", "PAST");
    const { appointment } = await updateAppointment(appt.id, { status: "abgesagt" });
    await writeAudit("kunde", "termin.abgesagt", "appointment", appt.id, {});
    const mail = await notifyAppointment("cancel", appointment);
    return json({ ok: true, status: "abgesagt", mail: { sent: mail.sent } });
  });
}

import { NextRequest } from "next/server";
import { normalizeAppointmentId } from "@/lib/ids";
import { requireAdmin } from "@/lib/server/auth";
import { writeAudit } from "@/lib/server/audit";
import { getAppointment } from "@/lib/server/booking";
import { badRequest, guard, json } from "@/lib/server/http";
import { notifyAppointment } from "@/lib/server/mail";

export const dynamic = "force-dynamic";

/** Bestätigung (mit PDF) erneut senden. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const appt = await getAppointment(normalizeAppointmentId((await ctx.params).id));
    if (!appt.email) throw badRequest("Für diesen Termin ist keine E-Mail-Adresse hinterlegt.");
    const mail = await notifyAppointment("confirmation", appt);
    await writeAudit(admin.email ?? admin.uid, "mail.erneut", "appointment", appt.id, { sent: mail.sent });
    return json({ mail });
  });
}

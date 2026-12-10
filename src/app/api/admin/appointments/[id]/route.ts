import { NextRequest } from "next/server";
import { normalizeAppointmentId } from "@/lib/ids";
import { requireAdmin } from "@/lib/server/auth";
import { writeAudit } from "@/lib/server/audit";
import { deleteAppointment, updateAppointment, type PatchInput } from "@/lib/server/booking";
import { adminDb } from "@/lib/server/firebase-admin";
import { guard, json } from "@/lib/server/http";
import { notifyAppointment } from "@/lib/server/mail";
import { adminPatchSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const id = normalizeAppointmentId((await ctx.params).id);
    const { sendMail, ...patch } = adminPatchSchema.parse(await req.json().catch(() => ({})));
    if (patch.email !== undefined) patch.email = patch.email.toLowerCase();
    if (patch.typeId && patch.typeName === undefined) {
      const t = await adminDb().doc(`appointmentTypes/${patch.typeId}`).get();
      if (t.exists) patch.typeName = (t.data() as { name: string }).name;
    }
    const { appointment, kind } = await updateAppointment(id, patch as PatchInput);
    await writeAudit(admin.email ?? admin.uid, `termin.${kind === "none" ? "geaendert" : kind}`, "appointment", id, { fields: Object.keys(patch) });
    let mail: { sent: boolean; skipped?: string; error?: string } = { sent: false, skipped: "keine Benachrichtigung nötig" };
    if (sendMail !== false && appointment.email) {
      if (kind === "change") mail = await notifyAppointment("change", appointment);
      else if (kind === "cancel") mail = await notifyAppointment("cancel", appointment);
      else if (kind === "reactivate") mail = await notifyAppointment("confirmation", appointment);
    }
    return json({ appointment, kind, mail });
  });
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const id = normalizeAppointmentId((await ctx.params).id);
    const a = await deleteAppointment(id);
    await writeAudit(admin.email ?? admin.uid, "termin.geloescht", "appointment", id, { startMs: a.startMs, name: `${a.firstName} ${a.lastName}`.trim() });
    return json({ ok: true });
  });
}

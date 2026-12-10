import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { writeAudit } from "@/lib/server/audit";
import { adminDb } from "@/lib/server/firebase-admin";
import { guard, json, notFound } from "@/lib/server/http";
import { notifyWaitlist } from "@/lib/server/mail";
import { getCalendar } from "@/lib/server/settings";
import type { WaitlistEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const ref = adminDb().doc(`waitlist/${(await ctx.params).id}`);
    const snap = await ref.get();
    if (!snap.exists) throw notFound();
    const w = { ...(snap.data() as Omit<WaitlistEntry, "id">), id: snap.id };
    const cal = await getCalendar(w.calendarId);
    const mail = await notifyWaitlist(w, cal.slug);
    if (mail.sent) await ref.update({ status: "benachrichtigt" });
    await writeAudit(admin.email ?? admin.uid, "warteliste.benachrichtigt", "waitlist", w.id, { sent: mail.sent });
    return json({ mail });
  });
}

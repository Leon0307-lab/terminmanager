import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { writeAudit } from "@/lib/server/audit";
import { exportAll } from "@/lib/server/backup";
import { guard } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Manueller Backup-Download (JSON). */
export async function GET(req: NextRequest) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    const data = await exportAll();
    await writeAudit(admin.email ?? admin.uid, "backup.download", "system", "backup", {});
    const date = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify({ createdAt: Date.now(), data }, null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="terminmanager-backup-${date}.json"`, "Cache-Control": "no-store" },
    });
  });
}

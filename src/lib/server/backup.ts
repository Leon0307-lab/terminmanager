import "server-only";
import { adminDb, adminStorage } from "./firebase-admin";

export const BACKUP_COLLECTIONS = [
  "calendars", "appointmentTypes", "appointments", "persons", "availability", "emailTemplates", "waitlist", "settings", "auditLog",
] as const;

/** Vollständiger Export aller Sammlungen als JSON-Objekt. */
export async function exportAll(): Promise<Record<string, Record<string, unknown>>> {
  const db = adminDb();
  const out: Record<string, Record<string, unknown>> = {};
  for (const c of BACKUP_COLLECTIONS) {
    const snap = await db.collection(c).get();
    out[c] = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
  }
  return out;
}

/** Schreibt das Tagesbackup in Firebase Storage und behält die letzten 30. */
export async function storeBackup(): Promise<{ path: string; docs: number }> {
  const data = await exportAll();
  const date = new Date().toISOString().slice(0, 10);
  const bucket = adminStorage().bucket();
  const path = `backups/${date}.json`;
  await bucket.file(path).save(JSON.stringify({ createdAt: Date.now(), data }), { contentType: "application/json" });
  const [files] = await bucket.getFiles({ prefix: "backups/" });
  const old = files.map((f) => f.name).sort().slice(0, Math.max(0, files.length - 30));
  await Promise.all(old.map((n) => bucket.file(n).delete().catch(() => undefined)));
  return { path, docs: Object.values(data).reduce((n, c) => n + Object.keys(c).length, 0) };
}

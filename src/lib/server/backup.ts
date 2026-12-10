import "server-only";
import { adminDb } from "./firebase-admin";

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

const CHUNK_BYTES = 700_000; // Firestore-Dokumente sind auf 1 MiB begrenzt
const KEEP_DAYS = 14;

/**
 * Tagesbackup in Firestore (Sammlung "backups"), ohne Firebase Storage.
 * ACHTUNG: Das schützt vor versehentlichem Löschen/Überschreiben, NICHT vor dem Verlust des Firebase-Projekts.
 * Für ein echtes Backup regelmäßig den JSON-Download unter Einstellungen nutzen und extern ablegen.
 */
export async function storeBackup(): Promise<{ path: string; docs: number; parts: number }> {
  const data = await exportAll();
  const date = new Date().toISOString().slice(0, 10);
  const db = adminDb();
  const parent = db.doc(`backups/${date}`);

  // vorhandenes Backup desselben Tages ersetzen
  const old = await parent.collection("parts").get();
  await Promise.all(old.docs.map((d) => d.ref.delete()));

  let parts = 0;
  for (const [collection, docs] of Object.entries(data)) {
    let chunk: Record<string, unknown> = {};
    let size = 0;
    let n = 0;
    const flush = async () => {
      if (!Object.keys(chunk).length) return;
      await parent.collection("parts").doc(`${collection}_${n++}`).set({ collection, json: JSON.stringify(chunk) });
      parts++;
      chunk = {};
      size = 0;
    };
    for (const [id, value] of Object.entries(docs)) {
      const len = JSON.stringify(value).length;
      if (size + len > CHUNK_BYTES) await flush();
      chunk[id] = value;
      size += len;
    }
    await flush();
  }
  await parent.set({ createdAt: Date.now(), parts });

  // alte Backups löschen
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  const all = await db.collection("backups").get();
  for (const b of all.docs.filter((d) => d.id < cutoff)) {
    const ps = await b.ref.collection("parts").get();
    await Promise.all(ps.docs.map((d) => d.ref.delete()));
    await b.ref.delete();
  }
  return { path: `backups/${date}`, docs: Object.values(data).reduce((n, c) => n + Object.keys(c).length, 0), parts };
}

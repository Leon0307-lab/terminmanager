import "server-only";
import { newSlug, newToken } from "../ids";
import { DEFAULT_AVAILABILITY } from "../slots";
import { adminDb } from "./firebase-admin";
import { DEFAULT_BUSINESS } from "./settings";

/** Legt beim ersten Start Kalender, Terminarten und Einstellungen an (nur wenn noch nichts existiert). */
export async function ensureSeed(ownerUid: string): Promise<{ created: boolean }> {
  const db = adminDb();
  const existing = await db.collection("calendars").limit(1).get();
  if (!existing.empty) return { created: false };

  const now = Date.now();
  const work = db.collection("calendars").doc();
  const priv = db.collection("calendars").doc();
  const batch = db.batch();
  batch.set(work, { name: "Beruflich", kind: "beruflich", color: "#1656f0", bookable: true, slug: newSlug(), ownerUid, memberUids: [ownerUid], createdAt: now });
  batch.set(priv, { name: "Privat", kind: "privat", color: "#16a34a", bookable: false, slug: newSlug(), ownerUid, memberUids: [ownerUid], createdAt: now });
  batch.set(db.doc(`availability/${work.id}`), DEFAULT_AVAILABILITY);
  batch.set(db.doc(`availability/${priv.id}`), { ...DEFAULT_AVAILABILITY, weekly: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } });

  const types: [string, number, string, string][] = [
    ["Erstberatung", 30, "Kennenlernen und Bedarfsklärung", "#1656f0"],
    ["Kurztermin", 15, "Kurze Rückfrage oder Übergabe", "#0891b2"],
    ["Vor-Ort-Termin", 60, "Einrichtung oder Fehlersuche", "#7c3aed"],
  ];
  for (const [name, durationMin, description, color] of types) {
    batch.set(db.collection("appointmentTypes").doc(), { name, durationMin, description, color, calendarId: work.id, active: true, publicBookable: true });
  }
  batch.set(db.doc("settings/main"), { ...DEFAULT_BUSINESS, icsToken: newToken(32) });
  await batch.commit();
  return { created: true };
}

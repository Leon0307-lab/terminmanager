"use client";
// Alle Datenbankzugriffe laufen direkt im Browser gegen Firestore (kein Server).
// Schutz: Firestore-Sicherheitsregeln (firestore.rules) + Transaktionen mit Sperr-Dokumenten.
import {
  Firestore, addDoc, collection, deleteDoc, doc, documentId, getDoc, getDocs, limit, orderBy, query, runTransaction, setDoc, where, writeBatch,
} from "firebase/firestore";
import { fbDb } from "./firebase-client";
import { newAppointmentId, newSlug, newToken } from "./ids";
import { DEFAULT_AVAILABILITY, LOCK_UNIT_MS, Interval, computeSlots, isStartAllowed, lockEnd } from "./slots";
import { addDays, zonedToUtcMs } from "./time";
import type { Appointment, AppointmentType, AvailabilityConfig, BusinessSettings, CalendarDoc, Person } from "./types";

/** Datenbank-Sperren: pro Kalender und 15-Minuten-Abschnitt ein Dokument "slotLocks/<kalender>_<nummer>". */
const lockId = (calendarId: string, unit: number) => `${calendarId}_${unit}`;
const unitOf = (ms: number) => Math.floor(ms / LOCK_UNIT_MS);

export class ConflictError extends Error {
  constructor(msg = "Dieser Zeitraum ist bereits belegt. Bitte wähle eine andere Zeit.") {
    super(msg);
    this.name = "ConflictError";
  }
}

export const DEFAULT_BUSINESS: BusinessSettings = {
  businessName: "Avdija IT & Digitalservice",
  address: "Am Brinkhof 2, 33813 Oerlinghausen",
  phone: "",
  email: "",
  website: "",
};

/** Öffentliche Basis-Adresse der Seite inkl. Unterordner (GitHub Pages: /terminmanager). */
export function appBase(): string {
  const bp = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return `${location.origin}${bp}`;
}

// ---------- Lesen (öffentlich erlaubt) ----------
export async function getBusiness(db: Firestore = fbDb()): Promise<BusinessSettings> {
  const snap = await getDoc(doc(db, "settings", "main"));
  return { ...DEFAULT_BUSINESS, ...(snap.exists() ? (snap.data() as Partial<BusinessSettings>) : {}) };
}

export async function getAvailability(calendarId: string): Promise<AvailabilityConfig> {
  const snap = await getDoc(doc(fbDb(), "availability", calendarId));
  return { ...DEFAULT_AVAILABILITY, ...(snap.exists() ? (snap.data() as Partial<AvailabilityConfig>) : {}), bufferMinutes: 0 };
}

export async function getCalendarBySlug(slug: string): Promise<CalendarDoc | null> {
  // Beide Bedingungen sind nötig, damit die Sicherheitsregeln die Abfrage zulassen
  const q = query(collection(fbDb(), "calendars"), where("slug", "==", slug), where("bookable", "==", true), limit(1));
  const snap = await getDocs(q);
  const d = snap.docs[0];
  return d ? ({ ...(d.data() as Omit<CalendarDoc, "id">), id: d.id } as CalendarDoc) : null;
}

export async function getPublicTypes(calendarId: string): Promise<AppointmentType[]> {
  const q = query(collection(fbDb(), "appointmentTypes"), where("active", "==", true), where("publicBookable", "==", true));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<AppointmentType, "id">), id: d.id }))
    .filter((t) => (t.calendarId === null || t.calendarId === calendarId) && t.durationMin <= 60 && t.durationMin % 15 === 0)
    .sort((a, b) => a.durationMin - b.durationMin);
}

/** Belegte Zeiträume eines Kalenders rund um einen Tag (aus den Sperr-Dokumenten, ohne persönliche Daten). */
export async function loadBusy(calendarId: string, date: string, tz: string): Promise<Interval[]> {
  const from = unitOf(zonedToUtcMs(addDays(date, -1), "00:00", tz));
  const to = unitOf(zonedToUtcMs(addDays(date, 2), "00:00", tz));
  // Abfrage über die Dokument-ID (<kalender>_<7-stellige Nummer>): braucht keinen zusätzlichen Index
  const q = query(collection(fbDb(), "slotLocks"), where(documentId(), ">=", lockId(calendarId, from)), where(documentId(), "<", lockId(calendarId, to)));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const u = (d.data() as { u: number }).u;
    return { startMs: u * LOCK_UNIT_MS, endMs: (u + 1) * LOCK_UNIT_MS };
  });
}

export async function slotsFor(cal: CalendarDoc, date: string, durationMin: number, nowMs = Date.now()) {
  const cfg = await getAvailability(cal.id);
  const busy = await loadBusy(cal.id, date, cfg.timezone);
  return computeSlots({ cfg, date, durationMin, busy, nowMs });
}

// ---------- Buchen / Ändern ----------
export interface NewAppointment {
  calendarId: string;
  typeId: string | null;
  typeName: string;
  title?: string;
  startMs: number;
  durationMin: number;
  status: Appointment["status"];
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  reason: string;
  notes?: string;
  personId?: string | null;
  source: "public" | "admin";
  seriesId?: string | null;
}

function lockRefs(db: Firestore, calendarId: string, startMs: number, durationMin: number) {
  const first = unitOf(startMs);
  const count = Math.ceil(durationMin / (LOCK_UNIT_MS / 60000));
  return Array.from({ length: count }, (_, i) => ({ u: first + i, ref: doc(db, "slotLocks", lockId(calendarId, first + i)) }));
}

/** Legt einen Termin samt Sperren in einer Transaktion an. Ist ein Abschnitt belegt, passiert nichts (ConflictError). */
export async function createAppointment(input: NewAppointment, nowMs: number = Date.now()): Promise<Appointment> {
  if (input.startMs % LOCK_UNIT_MS !== 0) throw new Error("Startzeit muss auf eine Viertelstunde fallen.");
  if (input.durationMin < 15 || input.durationMin % 15 !== 0) throw new Error("Die Dauer muss ein Vielfaches von 15 Minuten sein.");
  const db = fbDb();
  const key = newToken(32);
  const appt: Appointment = {
    key,
    id: newAppointmentId(),
    calendarId: input.calendarId,
    typeId: input.typeId,
    typeName: input.typeName,
    title: input.title ?? "",
    startMs: input.startMs,
    endMs: input.startMs + input.durationMin * 60000,
    lockEndMs: lockEnd(input.startMs, input.durationMin, 0),
    durationMin: input.durationMin,
    lockUnit: unitOf(input.startMs),
    lockCount: input.durationMin / 15,
    status: input.status,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    email: input.email,
    reason: input.reason,
    notes: input.notes ?? "",
    personId: input.personId ?? null,
    source: input.source,
    seriesId: input.seriesId ?? null,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
  const locks = lockRefs(db, input.calendarId, input.startMs, input.durationMin);
  await runTransaction(db, async (tx) => {
    const snaps = await Promise.all(locks.map((l) => tx.get(l.ref)));
    if (snaps.some((s) => s.exists())) throw new ConflictError();
    for (const l of locks) tx.set(l.ref, { calendarId: input.calendarId, u: l.u });
    tx.set(doc(db, "appointments", key), appt);
  });
  return appt;
}

export async function getAppointmentByKey(key: string): Promise<Appointment | null> {
  const snap = await getDoc(doc(fbDb(), "appointments", key));
  return snap.exists() ? ({ ...(snap.data() as Appointment), key: snap.id }) : null;
}

/** Absage durch den Kunden: nur Status ändern. Die Sperren gibt die Admin-Oberfläche beim nächsten Öffnen frei. */
export async function cancelByCustomer(key: string): Promise<void> {
  await setDoc(doc(fbDb(), "appointments", key), { status: "abgesagt", updatedAt: Date.now() }, { merge: true });
}

export type ChangeKind = "none" | "change" | "cancel" | "reactivate";

export type Patch = Partial<Pick<Appointment, "calendarId" | "typeId" | "typeName" | "title" | "startMs" | "durationMin" | "status" | "firstName" | "lastName" | "phone" | "email" | "reason" | "notes">>;

/** Änderung (Admin): verschiebt die Sperren mit; Überschneidungen werden abgelehnt. */
export async function updateAppointment(key: string, patch: Patch, nowMs = Date.now()): Promise<{ appointment: Appointment; kind: ChangeKind }> {
  const db = fbDb();
  const ref = doc(db, "appointments", key);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Termin nicht gefunden.");
    const old = { ...(snap.data() as Appointment), key };
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Patch;
    const merged: Appointment = { ...old, ...clean, updatedAt: nowMs };
    if (merged.startMs % LOCK_UNIT_MS !== 0) throw new Error("Startzeit muss auf eine Viertelstunde fallen.");
    if (merged.durationMin % 15 !== 0) throw new Error("Die Dauer muss ein Vielfaches von 15 Minuten sein.");
    merged.endMs = merged.startMs + merged.durationMin * 60000;
    merged.lockEndMs = lockEnd(merged.startMs, merged.durationMin, 0);
    merged.lockUnit = unitOf(merged.startMs);
    merged.lockCount = merged.durationMin / 15;

    const oldLocks = old.status === "abgesagt" ? [] : lockRefs(db, old.calendarId, old.startMs, old.durationMin);
    const newLocks = merged.status === "abgesagt" ? [] : lockRefs(db, merged.calendarId, merged.startMs, merged.durationMin);
    const oldPaths = new Set(oldLocks.map((l) => l.ref.path));
    const newPaths = new Set(newLocks.map((l) => l.ref.path));
    const toCheck = newLocks.filter((l) => !oldPaths.has(l.ref.path));
    const snaps = await Promise.all(toCheck.map((l) => tx.get(l.ref)));
    if (snaps.some((s) => s.exists())) throw new ConflictError("Der neue Zeitraum ist bereits belegt.");
    for (const l of oldLocks) if (!newPaths.has(l.ref.path)) tx.delete(l.ref);
    for (const l of toCheck) tx.set(l.ref, { calendarId: merged.calendarId, u: l.u });
    tx.set(ref, merged);

    let kind: ChangeKind = "none";
    if (merged.status === "abgesagt" && old.status !== "abgesagt") kind = "cancel";
    else if (old.status === "abgesagt" && merged.status !== "abgesagt") kind = "reactivate";
    else if (merged.startMs !== old.startMs || merged.calendarId !== old.calendarId || merged.durationMin !== old.durationMin) kind = "change";
    return { appointment: merged, kind };
  });
}

export async function deleteAppointment(key: string): Promise<void> {
  const db = fbDb();
  const ref = doc(db, "appointments", key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const a = snap.data() as Appointment;
    // Sperren nur löschen, wenn der Termin sie noch hält (nicht abgesagt)
    if (a.status !== "abgesagt") for (const l of lockRefs(db, a.calendarId, a.startMs, a.durationMin)) tx.delete(l.ref);
    tx.delete(ref);
  });
}

/** Gibt die Sperren abgesagter Termine frei (vom Kunden abgesagt). Läuft beim Öffnen des Adminbereichs. */
export async function releaseCancelledLocks(now = Date.now()): Promise<number> {
  const db = fbDb();
  const snap = await getDocs(query(collection(db, "appointments"), where("status", "==", "abgesagt")));
  let freed = 0;
  for (const d of snap.docs) {
    const a = d.data() as Appointment;
    if (a.endMs < now) continue; // vergangene Termine blockieren nichts mehr
    for (const l of lockRefs(db, a.calendarId, a.startMs, a.durationMin)) {
      const s = await getDoc(l.ref);
      if (s.exists()) {
        await deleteDoc(l.ref);
        freed++;
      }
    }
  }
  return freed;
}

/** Entfernt Sperren ohne zugehörigen Termin (z. B. nach Spam/Abbrüchen). */
export async function removeOrphanLocks(): Promise<number> {
  const db = fbDb();
  const [locks, appts] = await Promise.all([getDocs(collection(db, "slotLocks")), getDocs(query(collection(db, "appointments"), where("startMs", ">=", 0)))]);
  const held = new Set<string>();
  for (const d of appts.docs) {
    const a = d.data() as Appointment;
    if (a.status === "abgesagt") continue;
    for (const l of lockRefs(db, a.calendarId, a.startMs, a.durationMin)) held.add(l.ref.path);
  }
  const orphans = locks.docs.filter((l) => !held.has(l.ref.path));
  for (let i = 0; i < orphans.length; i += 400) {
    const b = writeBatch(db);
    orphans.slice(i, i + 400).forEach((o) => b.delete(o.ref));
    await b.commit();
  }
  return orphans.length;
}

export async function upsertPerson(p: Pick<Person, "firstName" | "lastName" | "phone" | "email">): Promise<string | null> {
  if (!p.email) return null;
  const db = fbDb();
  const email = p.email.toLowerCase();
  const found = await getDocs(query(collection(db, "persons"), where("email", "==", email), limit(1)));
  if (!found.empty) return found.docs[0].id;
  const ref = doc(collection(db, "persons"));
  await setDoc(ref, { ...p, email, notes: "", createdAt: Date.now() });
  return ref.id;
}

export async function audit(actor: string, action: string, entityId: string, details: Record<string, unknown> = {}): Promise<void> {
  try {
    await setDoc(doc(collection(fbDb(), "auditLog")), { ts: Date.now(), actor, action, entityId, details });
  } catch {
    /* Protokoll ist nachrangig */
  }
}

/** Beim ersten Start: Kalender, Terminarten und Einstellungen anlegen. */
export async function ensureSeed(ownerUid: string): Promise<boolean> {
  const db = fbDb();
  const existing = await getDocs(query(collection(db, "calendars"), limit(1)));
  if (!existing.empty) return false;
  const now = Date.now();
  const work = doc(collection(db, "calendars"));
  const priv = doc(collection(db, "calendars"));
  const batch = writeBatch(db);
  batch.set(work, { name: "Beruflich", kind: "beruflich", color: "#1656f0", bookable: true, slug: newSlug(), ownerUid, memberUids: [ownerUid], createdAt: now });
  batch.set(priv, { name: "Privat", kind: "privat", color: "#16a34a", bookable: false, slug: newSlug(), ownerUid, memberUids: [ownerUid], createdAt: now });
  batch.set(doc(db, "availability", work.id), DEFAULT_AVAILABILITY);
  batch.set(doc(db, "availability", priv.id), { ...DEFAULT_AVAILABILITY, weekly: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } });
  for (const [name, durationMin, description, color] of [
    ["Erstberatung", 30, "Kennenlernen und Bedarfsklärung", "#1656f0"],
    ["Kurztermin", 15, "Kurze Rückfrage oder Übergabe", "#0891b2"],
    ["Vor-Ort-Termin", 60, "Einrichtung oder Fehlersuche", "#7c3aed"],
  ] as const) {
    batch.set(doc(collection(db, "appointmentTypes")), { name, durationMin, description, color, calendarId: work.id, active: true, publicBookable: true });
  }
  batch.set(doc(db, "settings", "main"), DEFAULT_BUSINESS);
  await batch.commit();
  return true;
}

export const BACKUP_COLLECTIONS = ["calendars", "appointmentTypes", "appointments", "persons", "availability", "waitlist", "settings", "auditLog"] as const;

export async function exportAll(): Promise<Record<string, Record<string, unknown>>> {
  const db = fbDb();
  const out: Record<string, Record<string, unknown>> = {};
  for (const c of BACKUP_COLLECTIONS) {
    const snap = await getDocs(query(collection(db, c), ...(c === "auditLog" ? [orderBy("ts", "desc"), limit(2000)] : [])));
    out[c] = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
  }
  return out;
}

/** Prüft die Öffnungsregeln (nur Oberfläche; die Sicherheitsregeln prüfen Kalender, Terminart, Dauer und Sperren). */
export { isStartAllowed };


// ---------- Scan / Check-in und Aufrufsystem ----------
/** Findet einen Termin über Termin-ID (TM-XXXXXXXX, Barcode) oder QR-Link (…/termin/?k=…). Nur Admin. */
export async function findAppointment(raw: string): Promise<Appointment | null> {
  const code = raw.trim();
  if (!code) return null;
  const m = code.match(/[?&]k=([A-Za-z0-9]{32})/);
  if (m) return getAppointmentByKey(m[1]);
  if (/^[A-Za-z0-9]{32}$/.test(code)) return getAppointmentByKey(code);
  // Scanner mit falschem Tastaturlayout liefern oft andere Sonderzeichen statt "-" (z. B. ß oder /) und vertauschen Y/Z.
  // Darum: nur Buchstaben und Ziffern vergleichen und beide Y/Z-Varianten probieren.
  const m2 = code.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/TM([A-Z0-9]{8})/);
  if (!m2) return null;
  const swapped = m2[1].replace(/[YZ]/g, (c) => (c === "Y" ? "Z" : "Y"));
  for (const part of Array.from(new Set([m2[1], swapped]))) {
    const snap = await getDocs(query(collection(fbDb(), "appointments"), where("id", "==", `TM-${part}`), limit(1)));
    const d = snap.docs[0];
    if (d) return { ...(d.data() as Appointment), key: d.id };
  }
  return null;
}

export interface CallDoc {
  id: string;
  number: string; // Termin-ID
  counter: string; // Schalter/Raum
  ts: number;
}

/** Ruft eine Termin-ID auf: die Anzeige-Seite zeigt sie groß und spielt einen Signalton. */
export async function callAppointment(number: string, counter: string): Promise<void> {
  await addDoc(collection(fbDb(), "calls"), { number, counter: counter.slice(0, 40), ts: Date.now() });
}

export async function clearCalls(): Promise<number> {
  const db = fbDb();
  const snap = await getDocs(collection(db, "calls"));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  return snap.size;
}

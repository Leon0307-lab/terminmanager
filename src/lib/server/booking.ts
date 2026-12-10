import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { DocumentReference } from "firebase-admin/firestore";
import { newAppointmentId, newToken } from "../ids";
import { Interval, LOCK_UNIT_MS, computeSlots, isStartAllowed, lockEnd } from "../slots";
import { addDays, zonedToUtcMs } from "../time";
import type { Appointment, AppointmentStatus, CalendarDoc, Person } from "../types";
import { adminDb } from "./firebase-admin";
import { HttpError, badRequest, conflict, notFound } from "./http";
import { getAvailability, getCalendar } from "./settings";

/**
 * DOPPELBUCHUNGSSCHUTZ
 * Jeder belegte 5-Minuten-Abschnitt eines Kalenders ist ein Dokument "slotLocks/{kalender}_{index}".
 * Termine werden nur in einer Firestore-Transaktion angelegt, die alle benötigten Sperren liest und
 * anlegt. Existiert eine Sperre bereits, bricht die Transaktion mit 409 ab. Zwei gleichzeitige
 * Buchungen können so nie denselben Abschnitt erhalten (Firestore serialisiert konkurrierende
 * Transaktionen auf denselben Dokumenten).
 */

const unitIndex = (ms: number) => Math.floor(ms / LOCK_UNIT_MS);

export function lockRefs(calendarId: string, startMs: number, lockEndMs: number): DocumentReference[] {
  const db = adminDb();
  const refs: DocumentReference[] = [];
  for (let i = unitIndex(startMs); i < Math.ceil(lockEndMs / LOCK_UNIT_MS); i++) {
    refs.push(db.doc(`slotLocks/${calendarId}_${i}`));
  }
  return refs;
}

export interface CreateInput {
  calendarId: string;
  typeId: string | null;
  typeName: string;
  title?: string;
  startMs: number;
  durationMin: number;
  status: AppointmentStatus;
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

export async function createAppointment(input: CreateInput, nowMs: number = Date.now()): Promise<Appointment> {
  if (input.startMs % LOCK_UNIT_MS !== 0) throw badRequest("Startzeit muss auf volle 5 Minuten fallen.");
  if (input.durationMin < 5 || input.durationMin % 5 !== 0) throw badRequest("Ungültige Dauer.");

  const cal = await getCalendar(input.calendarId);
  const cfg = await getAvailability(cal.id);

  if (input.source === "public") {
    if (!cal.bookable) throw notFound("Dieser Kalender ist nicht buchbar.");
    if (!isStartAllowed(cfg, input.startMs, input.durationMin, nowMs)) {
      throw conflict("Dieser Termin ist nicht (mehr) buchbar. Bitte wähle eine andere Zeit.");
    }
  }

  const endMs = input.startMs + input.durationMin * 60000;
  const lockEndMs = lockEnd(input.startMs, input.durationMin, cfg.bufferMinutes);
  const db = adminDb();
  const locks = lockRefs(cal.id, input.startMs, lockEndMs);

  for (let attempt = 0; attempt < 6; attempt++) {
    const id = newAppointmentId();
    const ref = db.doc(`appointments/${id}`);
    const appointment: Appointment = {
      id,
      calendarId: cal.id,
      typeId: input.typeId,
      typeName: input.typeName,
      title: input.title ?? "",
      startMs: input.startMs,
      endMs,
      lockEndMs,
      durationMin: input.durationMin,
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
      cancelToken: newToken(),
      createdAt: nowMs,
      updatedAt: nowMs,
    };
    const result = await db.runTransaction(async (tx) => {
      const snaps = await tx.getAll(ref, ...locks);
      if (snaps[0].exists) return "ID_COLLISION" as const;
      if (snaps.slice(1).some((s) => s.exists)) throw conflict();
      for (const l of locks) tx.set(l, { appointmentId: id, calendarId: cal.id, startMs: input.startMs });
      tx.set(ref, appointment);
      return "OK" as const;
    });
    if (result === "OK") return appointment;
  }
  throw new HttpError(500, "Termin-ID konnte nicht vergeben werden.", "ID_FAILED");
}

export type ChangeKind = "none" | "change" | "cancel" | "reactivate";

export interface PatchInput {
  calendarId?: string;
  typeId?: string | null;
  typeName?: string;
  title?: string;
  startMs?: number;
  durationMin?: number;
  status?: AppointmentStatus;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  reason?: string;
  notes?: string;
}

export async function updateAppointment(
  id: string,
  patch: PatchInput,
  nowMs: number = Date.now(),
): Promise<{ appointment: Appointment; kind: ChangeKind }> {
  const db = adminDb();
  const ref = db.doc(`appointments/${id}`);

  // Pufferzeit des (neuen) Kalenders vorab laden, damit die Transaktion nur lesen/schreiben muss.
  const pre = await ref.get();
  if (!pre.exists) throw notFound("Termin nicht gefunden.");
  const preData = pre.data() as Appointment;
  const targetCal = patch.calendarId ?? preData.calendarId;
  const cal = await getCalendar(targetCal);
  const cfg = await getAvailability(cal.id);

  if (patch.startMs !== undefined && patch.startMs % LOCK_UNIT_MS !== 0) throw badRequest("Startzeit muss auf volle 5 Minuten fallen.");

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound("Termin nicht gefunden.");
    const old = snap.data() as Appointment;

    const merged: Appointment = { ...old, ...stripUndefined(patch), calendarId: cal.id, updatedAt: nowMs };
    merged.endMs = merged.startMs + merged.durationMin * 60000;
    merged.lockEndMs = lockEnd(merged.startMs, merged.durationMin, cfg.bufferMinutes);

    const oldRefs = old.status === "abgesagt" ? [] : lockRefs(old.calendarId, old.startMs, old.lockEndMs);
    const newRefs = merged.status === "abgesagt" ? [] : lockRefs(merged.calendarId, merged.startMs, merged.lockEndMs);
    const oldIds = new Set(oldRefs.map((r) => r.path));
    const newIds = new Set(newRefs.map((r) => r.path));
    const toCheck = newRefs.filter((r) => !oldIds.has(r.path));

    if (toCheck.length) {
      const snaps = await tx.getAll(...toCheck);
      if (snaps.some((s) => s.exists)) throw conflict("Der neue Zeitraum ist bereits belegt.");
    }
    for (const r of oldRefs) if (!newIds.has(r.path)) tx.delete(r);
    for (const r of toCheck) tx.set(r, { appointmentId: id, calendarId: merged.calendarId, startMs: merged.startMs });
    tx.set(ref, merged);

    let kind: ChangeKind = "none";
    if (merged.status === "abgesagt" && old.status !== "abgesagt") kind = "cancel";
    else if (old.status === "abgesagt" && merged.status !== "abgesagt") kind = "reactivate";
    else if (merged.startMs !== old.startMs || merged.calendarId !== old.calendarId || merged.durationMin !== old.durationMin) kind = "change";
    return { appointment: merged, kind };
  });
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export async function deleteAppointment(id: string): Promise<Appointment> {
  const db = adminDb();
  const ref = db.doc(`appointments/${id}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound("Termin nicht gefunden.");
    const a = snap.data() as Appointment;
    for (const l of lockRefs(a.calendarId, a.startMs, a.lockEndMs)) tx.delete(l);
    tx.delete(ref);
    return a;
  });
}

export async function getAppointment(id: string): Promise<Appointment> {
  const snap = await adminDb().doc(`appointments/${id}`).get();
  if (!snap.exists) throw notFound("Termin nicht gefunden.");
  return snap.data() as Appointment;
}

export function tokenMatches(expected: string, given: string | null | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Belegte Intervalle (inkl. Puffer) eines Kalenders rund um einen Tag. */
export async function loadBusy(calendarId: string, date: string, tz: string): Promise<Interval[]> {
  const from = zonedToUtcMs(addDays(date, -1), "00:00", tz);
  const to = zonedToUtcMs(addDays(date, 2), "00:00", tz);
  const q = await adminDb().collection("appointments").where("startMs", ">=", from).where("startMs", "<", to).get();
  return q.docs
    .map((d) => d.data() as Appointment)
    .filter((a) => a.calendarId === calendarId && a.status !== "abgesagt")
    .map((a) => ({ startMs: a.startMs, endMs: a.lockEndMs }));
}

export async function slotsFor(cal: CalendarDoc, date: string, durationMin: number, nowMs: number = Date.now()) {
  const cfg = await getAvailability(cal.id);
  const busy = await loadBusy(cal.id, date, cfg.timezone);
  return computeSlots({ cfg, date, durationMin, busy, nowMs });
}

/** Legt Person an oder aktualisiert sie anhand der E-Mail-Adresse. */
export async function upsertPerson(p: Pick<Person, "firstName" | "lastName" | "phone" | "email">): Promise<string | null> {
  if (!p.email) return null;
  const db = adminDb();
  const email = p.email.toLowerCase();
  const q = await db.collection("persons").where("email", "==", email).limit(1).get();
  if (!q.empty) {
    const doc = q.docs[0];
    const cur = doc.data() as Person;
    await doc.ref.update({ phone: cur.phone || p.phone, firstName: cur.firstName || p.firstName, lastName: cur.lastName || p.lastName });
    return doc.id;
  }
  const ref = await db.collection("persons").add({ ...p, email, notes: "", createdAt: Date.now() });
  return ref.id;
}

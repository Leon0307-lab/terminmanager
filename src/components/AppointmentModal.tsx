"use client";
import { useEffect, useState } from "react";
import { BarcodeSvg, QrImage } from "@/components/Codes";
import { Field, Modal, StatusBadge, useToast } from "@/components/ui";
import { adminApi, adminFile, errMsg } from "@/lib/api-client";
import { addDays, formatDateTimeDe, timeToMinutes, utcMsToZoned, zonedToUtcMs } from "@/lib/time";
import { STATUS_LABEL, STATUS_LIST, type Appointment, type AppointmentStatus, type AppointmentType, type CalendarDoc, type Person } from "@/lib/types";

export interface ModalProps {
  appointment?: Appointment | null;
  defaults?: { date?: string; time?: string; calendarId?: string };
  calendars: CalendarDoc[];
  types: AppointmentType[];
  persons: Person[];
  onClose: () => void;
}

const lines = (a?: Appointment | null) => ({
  calendarId: a?.calendarId ?? "", typeId: a?.typeId ?? "", title: a?.title ?? "", date: "", time: "", durationMin: a?.durationMin ?? 30,
  status: (a?.status ?? "bestaetigt") as AppointmentStatus, firstName: a?.firstName ?? "", lastName: a?.lastName ?? "", phone: a?.phone ?? "",
  email: a?.email ?? "", reason: a?.reason ?? "", notes: a?.notes ?? "", sendMail: true, repeat: "", repeatCount: 4,
});

export function AppointmentModal({ appointment, defaults, calendars, types, persons, onClose }: ModalProps) {
  const toast = useToast();
  const isNew = !appointment;
  const [f, setF] = useState(() => {
    const base = lines(appointment);
    if (appointment) {
      const z = utcMsToZoned(appointment.startMs);
      return { ...base, date: z.date, time: z.time };
    }
    return { ...base, calendarId: defaults?.calendarId ?? calendars[0]?.id ?? "", date: defaults?.date ?? "", time: defaults?.time ?? "09:00" };
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setErr(""), [f.date, f.time, f.durationMin]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  function pickType(id: string) {
    const t = types.find((x) => x.id === id);
    setF((p) => ({ ...p, typeId: id, durationMin: t ? t.durationMin : p.durationMin }));
  }
  function pickPerson(id: string) {
    const p = persons.find((x) => x.id === id);
    if (p) setF((s) => ({ ...s, firstName: p.firstName, lastName: p.lastName, phone: p.phone, email: p.email }));
  }

  async function save() {
    setBusy(true);
    setErr("");
    try {
      const startMs = zonedToUtcMs(f.date, f.time);
      const type = types.find((t) => t.id === f.typeId);
      const common = {
        calendarId: f.calendarId, typeId: f.typeId || null, typeName: type?.name ?? appointment?.typeName ?? "", title: f.title, startMs,
        durationMin: Number(f.durationMin), status: f.status, firstName: f.firstName, lastName: f.lastName, phone: f.phone, email: f.email,
        reason: f.reason, notes: f.notes, sendMail: f.sendMail,
      };
      if (appointment) {
        const r = await adminApi<{ mail: { sent: boolean } }>(`/api/admin/appointments/${appointment.id}`, { method: "PATCH", body: common });
        toast(r.mail.sent ? "Gespeichert, E-Mail gesendet." : "Gespeichert.");
      } else {
        const body = { ...common, repeat: f.repeat ? { every: f.repeat, count: Number(f.repeatCount) } : null };
        const r = await adminApi<{ appointments: unknown[]; failed: { error: string }[]; mail: { sent: boolean } }>("/api/admin/appointments", { method: "POST", body });
        toast(`${r.appointments.length} Termin(e) angelegt${r.failed.length ? `, ${r.failed.length} wegen Überschneidung übersprungen` : ""}${r.mail.sent ? ", E-Mail gesendet" : ""}.`, r.failed.length ? "info" : "ok");
      }
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!appointment || !confirm("Termin endgültig löschen? (Zum Absagen stattdessen den Status auf „Abgesagt“ setzen.)")) return;
    setBusy(true);
    try {
      await adminApi(`/api/admin/appointments/${appointment.id}`, { method: "DELETE" });
      toast("Termin gelöscht.");
      onClose();
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  }

  async function file(path: string) {
    try { await adminFile(path); } catch (e) { toast(errMsg(e), "error"); }
  }
  async function resend() {
    try {
      const r = await adminApi<{ mail: { sent: boolean; error?: string; skipped?: string } }>(`/api/admin/appointments/${appointment!.id}/resend`, { method: "POST" });
      toast(r.mail.sent ? "E-Mail gesendet." : `Nicht gesendet: ${r.mail.error ?? r.mail.skipped ?? "unbekannt"}`, r.mail.sent ? "ok" : "error");
    } catch (e) { toast(errMsg(e), "error"); }
  }

  const end = f.date && f.time ? utcMsToZoned(zonedToUtcMs(f.date, f.time) + Number(f.durationMin) * 60000).time : "";
  return (
    <Modal title={isNew ? "Neuer Termin" : `Termin ${appointment.id}`} onClose={onClose} wide>
      {appointment && (
        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
          <QrImage value={`${location.origin}/termin/${appointment.id}?t=${appointment.cancelToken}`} size={96} className="rounded border border-slate-200" />
          <div className="min-w-[180px] flex-1">
            <StatusBadge status={appointment.status} />
            <BarcodeSvg value={appointment.id} height={44} className="mt-2 rounded border border-slate-200" />
            <p className="mt-1 font-mono text-sm font-bold">{appointment.id}</p>
          </div>
          <div className="flex flex-col gap-2">
            <button className="btn-secondary" onClick={() => file(`/api/admin/appointments/${appointment.id}/pdf`)}>Terminzettel (PDF)</button>
            <button className="btn-secondary" onClick={resend} disabled={!appointment.email}>Bestätigung erneut senden</button>
          </div>
          <p className="w-full text-xs text-slate-500">Erstellt {formatDateTimeDe(appointment.createdAt)} · {appointment.source === "public" ? "online gebucht" : "intern erfasst"}</p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kalender">
          <select className="input" value={f.calendarId} onChange={(e) => set("calendarId", e.target.value)}>
            {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Terminart">
          <select className="input" value={f.typeId} onChange={(e) => pickType(e.target.value)}>
            <option value="">– ohne –</option>
            {types.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.durationMin} Min.)</option>)}
          </select>
        </Field>
        <Field label="Datum"><input className="input" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Beginn"><input className="input" type="time" step={300} value={f.time} onChange={(e) => set("time", e.target.value)} /></Field>
          <Field label="Dauer (Min.)" hint={end && `Ende ${end} Uhr`}><input className="input" type="number" min={5} max={720} step={5} value={f.durationMin} onChange={(e) => set("durationMin", Number(e.target.value))} /></Field>
        </div>
        <Field label="Status">
          <select className="input" value={f.status} onChange={(e) => set("status", e.target.value as AppointmentStatus)}>
            {STATUS_LIST.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field label="Titel (z. B. für private Termine)"><input className="input" maxLength={160} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
        {isNew && (
          <Field label="Person übernehmen">
            <select className="input" defaultValue="" onChange={(e) => pickPerson(e.target.value)}>
              <option value="">– manuell eingeben –</option>
              {persons.map((p) => <option key={p.id} value={p.id}>{p.lastName}, {p.firstName}</option>)}
            </select>
          </Field>
        )}
        <Field label="Vorname"><input className="input" value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
        <Field label="Nachname"><input className="input" value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
        <Field label="Telefon"><input className="input" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="E-Mail"><input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
      </div>
      <div className="mt-3 grid gap-3">
        <Field label="Anliegen"><textarea className="input min-h-[64px]" maxLength={1000} value={f.reason} onChange={(e) => set("reason", e.target.value)} /></Field>
        <Field label="Interne Notizen (nur im Adminbereich sichtbar)"><textarea className="input min-h-[64px]" maxLength={4000} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        {isNew && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Wiederholen">
              <select className="input" value={f.repeat} onChange={(e) => set("repeat", e.target.value)}>
                <option value="">Einmalig</option><option value="weekly">Wöchentlich</option><option value="biweekly">Alle 2 Wochen</option><option value="monthly">Monatlich</option>
              </select>
            </Field>
            {f.repeat && <Field label="Anzahl Termine (inkl. erstem)"><input className="input" type="number" min={2} max={52} value={f.repeatCount} onChange={(e) => set("repeatCount", Number(e.target.value))} /></Field>}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.sendMail} onChange={(e) => set("sendMail", e.target.checked)} /> Kunden per E-Mail benachrichtigen (Bestätigung/Änderung/Absage mit PDF)</label>
      </div>
      {err && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        {appointment ? <button className="btn-ghost text-red-700" onClick={remove} disabled={busy}>Löschen</button> : <span />}
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={onClose}>Abbrechen</button>
          <button className="btn-primary" onClick={save} disabled={busy || !f.date || !f.time || !f.calendarId}>{busy ? "Speichern …" : "Speichern"}</button>
        </div>
      </div>
    </Modal>
  );
}

// kleine Helfer für Seiten
export const nameOf = (a: Appointment) => `${a.firstName} ${a.lastName}`.trim() || a.title || a.typeName || "(ohne Name)";
export { addDays, timeToMinutes };

"use client";
import { addDoc, collection, deleteDoc, doc, setDoc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useCalendars, useTypes } from "@/components/data";
import { Card, Field, PageTitle, Spinner, useToast } from "@/components/ui";
import { errMsg } from "@/lib/api-client";
import { fbDb } from "@/lib/firebase-client";
import { useDocument } from "@/lib/hooks";
import { DEFAULT_AVAILABILITY } from "@/lib/slots";
import { formatDateDe, weekdayLong } from "@/lib/time";
import type { AppointmentType, AvailabilityConfig, Block, BlockType, TimeRange } from "@/lib/types";

const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function VerfuegbarkeitPage() {
  const toast = useToast();
  const cals = useCalendars();
  const [calId, setCalId] = useState("");
  useEffect(() => { if (!calId && cals.data[0]) setCalId(cals.data[0].id); }, [cals.data, calId]);
  const remote = useDocument<AvailabilityConfig>(`availability/${calId}`, !!calId);
  const [cfg, setCfg] = useState<AvailabilityConfig>(DEFAULT_AVAILABILITY);
  useEffect(() => { if (!remote.loading) setCfg({ ...DEFAULT_AVAILABILITY, ...(remote.data ?? {}) }); }, [remote.data, remote.loading]);

  async function save() {
    try {
      const clean: AvailabilityConfig = { ...cfg, stepMinutes: Math.max(5, Math.round(cfg.stepMinutes / 5) * 5), bufferMinutes: Math.max(0, Math.round(cfg.bufferMinutes / 5) * 5) };
      for (const [d, ranges] of Object.entries(clean.weekly)) for (const r of ranges) if (r.from >= r.to) throw new Error(`${weekdayLong(Number(d))}: Ende muss nach Beginn liegen.`);
      await setDoc(doc(fbDb(), "availability", calId), clean);
      toast("Verfügbarkeit gespeichert.");
    } catch (e) { toast(errMsg(e), "error"); }
  }
  const setRanges = (wd: number, fn: (r: TimeRange[]) => TimeRange[]) => setCfg((c) => ({ ...c, weekly: { ...c.weekly, [wd]: fn(c.weekly[String(wd)] ?? []) } }));
  const addBlock = (type: BlockType) => setCfg((c) => ({ ...c, blocks: [...c.blocks, { id: Math.random().toString(36).slice(2, 9), type, fromDate: "", toDate: "", reason: "" }] }));
  const setBlock = (id: string, p: Partial<Block>) => setCfg((c) => ({ ...c, blocks: c.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)) }));

  if (cals.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Verfügbarkeit">
        <select className="input !w-auto" value={calId} onChange={(e) => setCalId(e.target.value)}>{cals.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="btn-primary" onClick={save}>Speichern</button>
      </PageTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Buchbare Zeiten pro Wochentag</h2>
          {ORDER.map((wd) => {
            const ranges = cfg.weekly[String(wd)] ?? [];
            return (
              <div key={wd} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-2 last:border-0 dark:border-slate-800">
                <span className="w-24 text-sm font-medium">{weekdayLong(wd)}</span>
                {ranges.length === 0 && <span className="text-sm text-slate-400">geschlossen</span>}
                {ranges.map((r, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <input type="time" className="input !w-auto !py-1" value={r.from} onChange={(e) => setRanges(wd, (l) => l.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />–
                    <input type="time" className="input !w-auto !py-1" value={r.to} onChange={(e) => setRanges(wd, (l) => l.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
                    <button className="btn-ghost px-2" onClick={() => setRanges(wd, (l) => l.filter((_, j) => j !== i))} aria-label="Entfernen">✕</button>
                  </span>
                ))}
                <button className="btn-ghost ml-auto px-2" onClick={() => setRanges(wd, (l) => [...l, { from: "09:00", to: "12:00" }])}>+ Zeitraum</button>
              </div>
            );
          })}
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-semibold">Regeln</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mindestvorlaufzeit (Minuten)" hint="Wie kurzfristig darf gebucht werden?"><input className="input" type="number" min={0} value={cfg.minLeadMinutes} onChange={(e) => setCfg({ ...cfg, minLeadMinutes: Number(e.target.value) })} /></Field>
              <Field label="Max. Vorausbuchung (Tage)"><input className="input" type="number" min={1} max={730} value={cfg.maxAdvanceDays} onChange={(e) => setCfg({ ...cfg, maxAdvanceDays: Number(e.target.value) })} /></Field>
              <Field label="Raster der Startzeiten (Min.)"><input className="input" type="number" min={5} step={5} value={cfg.stepMinutes} onChange={(e) => setCfg({ ...cfg, stepMinutes: Number(e.target.value) })} /></Field>
              <Field label="Puffer nach Terminen (Min.)"><input className="input" type="number" min={0} step={5} value={cfg.bufferMinutes} onChange={(e) => setCfg({ ...cfg, bufferMinutes: Number(e.target.value) })} /></Field>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.useHolidays} onChange={(e) => setCfg({ ...cfg, useHolidays: e.target.checked })} /> Gesetzliche Feiertage (NRW) automatisch sperren</label>
            <p className="mt-2 text-xs text-slate-500">Änderungen am Puffer gelten für neue Buchungen; bestehende Termine behalten ihren bisherigen Puffer.</p>
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Tägliche Pausen</h2>
            {cfg.breaks.map((b, i) => (
              <div key={i} className="mb-2 flex items-center gap-1">
                <input type="time" className="input !w-auto" value={b.from} onChange={(e) => setCfg({ ...cfg, breaks: cfg.breaks.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} />–
                <input type="time" className="input !w-auto" value={b.to} onChange={(e) => setCfg({ ...cfg, breaks: cfg.breaks.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} />
                <button className="btn-ghost px-2" onClick={() => setCfg({ ...cfg, breaks: cfg.breaks.filter((_, j) => j !== i) })}>✕</button>
              </div>
            ))}
            <button className="btn-secondary" onClick={() => setCfg({ ...cfg, breaks: [...cfg.breaks, { from: "12:00", to: "13:00" }] })}>+ Pause</button>
          </Card>
        </div>
        <Card className="lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Urlaub, Sperrzeiten, eigene Feiertage</h2>
            <div className="flex gap-2"><button className="btn-secondary" onClick={() => addBlock("urlaub")}>+ Urlaub</button><button className="btn-secondary" onClick={() => addBlock("sperre")}>+ Sperrzeit</button><button className="btn-secondary" onClick={() => addBlock("feiertag")}>+ Feiertag</button></div>
          </div>
          {cfg.blocks.length === 0 && <p className="text-sm text-slate-500">Keine Einträge.</p>}
          {cfg.blocks.map((b) => (
            <div key={b.id} className="mb-2 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-800">
              <span className="badge bg-slate-100 dark:bg-slate-800">{b.type}</span>
              <Field label="Von"><input type="date" className="input" value={b.fromDate} onChange={(e) => setBlock(b.id, { fromDate: e.target.value, toDate: b.toDate || e.target.value })} /></Field>
              <Field label="Bis (inkl.)"><input type="date" className="input" value={b.toDate} onChange={(e) => setBlock(b.id, { toDate: e.target.value })} /></Field>
              <Field label="Uhrzeit von (optional)"><input type="time" className="input" value={b.fromTime ?? ""} onChange={(e) => setBlock(b.id, { fromTime: e.target.value || undefined })} /></Field>
              <Field label="bis"><input type="time" className="input" value={b.toTime ?? ""} onChange={(e) => setBlock(b.id, { toTime: e.target.value || undefined })} /></Field>
              <Field label="Grund"><input className="input" value={b.reason ?? ""} onChange={(e) => setBlock(b.id, { reason: e.target.value })} /></Field>
              <button className="btn-ghost text-red-700" onClick={() => setCfg({ ...cfg, blocks: cfg.blocks.filter((x) => x.id !== b.id) })}>Entfernen</button>
              {b.fromDate && <span className="text-xs text-slate-500">{formatDateDe(b.fromDate)}{b.toDate && b.toDate !== b.fromDate && ` – ${formatDateDe(b.toDate)}`}</span>}
            </div>
          ))}
          <p className="mt-2 text-xs text-slate-500">Bereits gebuchte Termine in gesperrten Zeiten bleiben bestehen; es kann nur nichts Neues gebucht werden.</p>
        </Card>
        <TypesCard calendarId={calId} />
      </div>
    </>
  );
}

function TypesCard({ calendarId }: { calendarId: string }) {
  const toast = useToast();
  const types = useTypes();
  async function add() {
    await addDoc(collection(fbDb(), "appointmentTypes"), { name: "Neue Terminart", durationMin: 30, description: "", color: "#1656f0", calendarId, active: true, publicBookable: true } satisfies Omit<AppointmentType, "id">);
  }
  async function patch(id: string, p: Partial<AppointmentType>) {
    try { await updateDoc(doc(fbDb(), "appointmentTypes", id), p); } catch (e) { toast(errMsg(e), "error"); }
  }
  return (
    <Card className="lg:col-span-2">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Terminarten und Dauern</h2><button className="btn-secondary" onClick={add}>+ Terminart</button></div>
      <div className="space-y-2">
        {types.data.map((t) => (
          <div key={t.id} className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-800">
            <Field label="Name"><input className="input" defaultValue={t.name} onBlur={(e) => e.target.value !== t.name && patch(t.id, { name: e.target.value })} /></Field>
            <Field label="Dauer (Min.)"><input className="input !w-24" type="number" min={5} step={5} defaultValue={t.durationMin} onBlur={(e) => patch(t.id, { durationMin: Math.max(5, Math.round(Number(e.target.value) / 5) * 5) })} /></Field>
            <Field label="Beschreibung"><input className="input" defaultValue={t.description} onBlur={(e) => patch(t.id, { description: e.target.value })} /></Field>
            <Field label="Farbe"><input type="color" className="h-10 w-12 rounded border" defaultValue={t.color} onBlur={(e) => patch(t.id, { color: e.target.value })} /></Field>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" checked={t.active} onChange={(e) => patch(t.id, { active: e.target.checked })} />aktiv</label>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" checked={t.publicBookable} onChange={(e) => patch(t.id, { publicBookable: e.target.checked })} />öffentlich buchbar</label>
            <button className="btn-ghost pb-2 text-red-700" onClick={() => confirm("Terminart löschen? Bestehende Termine bleiben erhalten.") && deleteDoc(doc(fbDb(), "appointmentTypes", t.id))}>Löschen</button>
          </div>
        ))}
      </div>
    </Card>
  );
}

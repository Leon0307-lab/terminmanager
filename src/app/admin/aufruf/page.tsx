"use client";
// Aufruf-Steuerung: heutige Termine, per Klick aufrufen (Anzeige + Signalton) und Status setzen.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { nameOf } from "@/components/AppointmentModal";
import { useAppointmentsRange } from "@/components/data";
import { Empty, PageTitle, Spinner, StatusBadge, useToast } from "@/components/ui";
import { audit, callAppointment, clearCalls, updateAppointment } from "@/lib/db";
import { fbAuth } from "@/lib/firebase-client";
import { addDays, todayStr, utcMsToZoned, zonedToUtcMs } from "@/lib/time";
import type { Appointment, AppointmentStatus } from "@/lib/types";
import { errMsg, withBase } from "@/lib/util";

export default function AufrufPage() {
  const toast = useToast();
  const today = todayStr();
  const appts = useAppointmentsRange(zonedToUtcMs(today, "00:00"), zonedToUtcMs(addDays(today, 1), "00:00"));
  const [counter, setCounter] = useState("Schalter 1");
  const [lastCalled, setLastCalled] = useState("");
  useEffect(() => { try { setCounter(localStorage.getItem("counter") ?? "Schalter 1"); } catch { /* ignorieren */ } }, []);
  const list = useMemo(() => appts.data.filter((a) => a.status !== "abgesagt"), [appts.data]);

  async function call(a: Appointment) {
    try {
      await callAppointment(a.id, counter);
      setLastCalled(a.id);
      if (a.status === "gebucht" || a.status === "bestaetigt") await updateAppointment(a.key, { status: "erschienen" });
      toast(`${a.id} aufgerufen`);
    } catch (e) { toast(errMsg(e), "error"); }
  }
  async function setStatus(a: Appointment, status: AppointmentStatus) {
    try {
      await updateAppointment(a.key, { status });
      void audit(fbAuth().currentUser?.email ?? "admin", `status.${status}`, a.id);
    } catch (e) { toast(errMsg(e), "error"); }
  }

  if (appts.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Aufruf">
        <a className="btn-primary" href={withBase("/anzeige/")} target="_blank" rel="noopener noreferrer">🖥️ Anzeige öffnen</a>
        <Link className="btn-secondary" href="/admin/scan/">Scan / Check-in</Link>
      </PageTitle>
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">Schalter / Raum
          <input className="input mt-1" value={counter} onChange={(e) => { setCounter(e.target.value); try { localStorage.setItem("counter", e.target.value); } catch { /* ignorieren */ } }} />
        </label>
        <button className="btn-ghost text-red-700" onClick={() => confirm("Alle bisherigen Aufrufe von der Anzeige löschen?") && clearCalls().then(() => toast("Anzeige zurückgesetzt.")).catch((e) => toast(errMsg(e), "error"))}>Anzeige zurücksetzen</button>
        <p className="w-full text-xs text-slate-500">Die Anzeige-Seite (<code>{withBase("/anzeige/")}</code>) auf dem Wartebereich-Bildschirm öffnen, einmal tippen um den Ton zu aktivieren (Vollbild: F11). Dort erscheinen nur Termin-ID und Schalter. Aufrufen setzt „gebucht/bestätigt“ automatisch auf „erschienen“.</p>
      </div>
      {appts.error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{appts.error}</p>}
      {list.length === 0 ? <Empty>Heute stehen keine Termine an.</Empty> : (
        <div className="space-y-2">
          {list.map((a) => (
            <div key={a.key} className={`card flex flex-wrap items-center gap-3 ${a.id === lastCalled ? "ring-2 ring-brand-500" : ""} ${a.status === "abgeschlossen" ? "opacity-60" : ""}`}>
              <span className="w-14 text-lg font-bold">{utcMsToZoned(a.startMs).time}</span>
              <div className="min-w-[160px] flex-1">
                <p className="font-mono text-lg font-bold">{a.id}</p>
                <p className="text-sm text-slate-500">{nameOf(a)} · {a.typeName}</p>
              </div>
              <StatusBadge status={a.status} />
              <button className="btn-primary" onClick={() => call(a)}>🔔 Aufrufen</button>
              <button className="btn-secondary" onClick={() => setStatus(a, "erschienen")}>Erschienen</button>
              <button className="btn-secondary" onClick={() => setStatus(a, "abgeschlossen")}>Fertig</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AppointmentModal, nameOf } from "@/components/AppointmentModal";
import { useAppointmentsRange, useCalendars, usePersons, useTypes } from "@/components/data";
import { Empty, PageTitle, Spinner, StatusBadge, useToast } from "@/components/ui";
import { slipsPdf } from "@/lib/admin-docs";
import { errMsg, openPdf } from "@/lib/util";
import { addDays, formatDateDe, todayStr, utcMsToZoned, zonedToUtcMs } from "@/lib/time";
import { STATUS_LABEL, STATUS_LIST, type Appointment } from "@/lib/types";

export default function TerminePage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}

function Inner() {
  const toast = useToast();
  const initialId = useSearchParams().get("q") ?? "";
  const [from, setFrom] = useState(addDays(todayStr(), -30));
  const [to, setTo] = useState(addDays(todayStr(), 90));
  const [q, setQ] = useState(initialId);
  const [status, setStatus] = useState("");
  const [calId, setCalId] = useState("");
  const [sel, setSel] = useState<Appointment | null>(null);
  const [create, setCreate] = useState(false);
  const cals = useCalendars();
  const types = useTypes();
  const persons = usePersons();
  const appts = useAppointmentsRange(zonedToUtcMs(from, "00:00"), zonedToUtcMs(addDays(to, 1), "00:00"));
  const calMap = useMemo(() => Object.fromEntries(cals.data.map((c) => [c.id, c])), [cals.data]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return appts.data.filter((a) =>
      (!status || a.status === status) && (!calId || a.calendarId === calId) &&
      (!s || [a.id, a.firstName, a.lastName, a.email, a.phone, a.reason, a.notes, a.typeName, a.title].join(" ").toLowerCase().includes(s)),
    );
  }, [appts.data, q, status, calId]);

  async function slips() {
    try { await openPdf(() => slipsPdf(from, to, calId || undefined), `Terminzettel-${from}_${to}.pdf`); } catch (e) { toast(errMsg(e), "error"); }
  }

  return (
    <>
      <PageTitle title="Termine">
        <button className="btn-secondary" onClick={slips} title="Alle Terminzettel im gewählten Zeitraum als eine PDF">🖨️ Alle Terminzettel (PDF)</button>
        <button className="btn-primary" onClick={() => setCreate(true)}>+ Neuer Termin</button>
      </PageTitle>
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input lg:col-span-2" placeholder="Suchen: Name, Termin-ID, Telefon, E-Mail, Notiz …" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Alle Status</option>
          {STATUS_LIST.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="input" value={calId} onChange={(e) => setCalId(e.target.value)}>
          <option value="">Alle Kalender</option>
          {cals.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="flex items-center gap-2"><input className="input" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} /><span>–</span><input className="input" type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
      </div>
      {appts.loading ? <Spinner /> : appts.error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{appts.error}</p> : list.length === 0 ? <Empty>Keine Termine gefunden.</Empty> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-slate-200 dark:border-slate-800">
              <tr><th className="table-th">Datum</th><th className="table-th">Person</th><th className="table-th">Terminart</th><th className="table-th">Termin-ID</th><th className="table-th">Kalender</th><th className="table-th">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((a) => {
                const z = utcMsToZoned(a.startMs);
                return (
                  <tr key={a.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => setSel(a)}>
                    <td className="table-td whitespace-nowrap"><b>{formatDateDe(z.date)}</b><br /><span className="text-slate-500">{z.time} · {a.durationMin} Min.</span></td>
                    <td className="table-td"><b>{nameOf(a)}</b><br /><span className="text-xs text-slate-500">{a.phone} {a.email}</span></td>
                    <td className="table-td">{a.typeName || "–"}{a.notes && <span title={a.notes}> 📝</span>}</td>
                    <td className="table-td font-mono text-xs">{a.id}</td>
                    <td className="table-td"><span className="inline-flex items-center gap-1.5 text-xs"><span className="h-2.5 w-2.5 rounded-full" style={{ background: calMap[a.calendarId]?.color }} />{calMap[a.calendarId]?.name}</span></td>
                    <td className="table-td"><StatusBadge status={a.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">{list.length} Termine angezeigt</p>
      {(sel || create) && <AppointmentModal appointment={sel} calendars={cals.data} types={types.data} persons={persons.data} onClose={() => { setSel(null); setCreate(false); }} />}
    </>
  );
}

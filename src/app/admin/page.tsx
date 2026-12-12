"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AppointmentModal, nameOf } from "@/components/AppointmentModal";
import { useAppointmentsRange, useCalendars, usePersons, useTypes, useWaitlist } from "@/components/data";
import { Card, Empty, PageTitle, Spinner, StatusBadge } from "@/components/ui";
import { dayOverviewPdf } from "@/lib/admin-docs";
import { openPdf } from "@/lib/util";
import { addDays, formatDateLongDe, startOfWeek, todayStr, utcMsToZoned, weekdayShort, zonedToUtcMs } from "@/lib/time";
import type { Appointment } from "@/lib/types";

export default function Dashboard() {
  const today = todayStr();
  const weekStart = startOfWeek(today);
  const from = zonedToUtcMs(weekStart, "00:00");
  const to = zonedToUtcMs(addDays(weekStart, 7), "00:00");
  const appts = useAppointmentsRange(from, to);
  const cals = useCalendars();
  const types = useTypes();
  const persons = usePersons();
  const wait = useWaitlist();
  const [sel, setSel] = useState<Appointment | null>(null);

  const calMap = useMemo(() => Object.fromEntries(cals.data.map((c) => [c.id, c])), [cals.data]);
  const active = appts.data.filter((a) => a.status !== "abgesagt");
  const todayList = active.filter((a) => utcMsToZoned(a.startMs).date === today);
  const openCount = active.filter((a) => a.status === "gebucht").length;
  const nextUp = active.filter((a) => a.endMs > Date.now())[0];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  if (appts.loading || cals.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Dashboard">
        <button className="btn-secondary" onClick={() => openPdf(() => dayOverviewPdf(today), `Tagesuebersicht-${today}.pdf`).catch((e) => alert(e instanceof Error ? e.message : "Fehler"))}>🖨️ Tagesübersicht drucken</button>
        <Link href="/admin/kalender/" className="btn-primary">+ Neuer Termin</Link>
      </PageTitle>
      {appts.error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{appts.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Heute" value={todayList.length} />
        <Stat label="Diese Woche" value={active.length} />
        <Stat label="Zu bestätigen (gebucht)" value={openCount} />
        <Stat label="Warteliste offen" value={wait.data.filter((w) => w.status === "offen").length} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Heute – {formatDateLongDe(today)}</h2>
          {todayList.length === 0 ? <Empty>Heute stehen keine Termine an.</Empty> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {todayList.map((a) => <Row key={a.id} a={a} color={calMap[a.calendarId]?.color} onClick={() => setSel(a)} />)}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Als Nächstes</h2>
          {nextUp ? (
            <button className="w-full text-left" onClick={() => setSel(nextUp)}>
              <p className="text-2xl font-bold">{utcMsToZoned(nextUp.startMs).time} Uhr</p>
              <p className="text-sm text-slate-500">{formatDateLongDe(utcMsToZoned(nextUp.startMs).date)}</p>
              <p className="mt-2 font-medium">{nameOf(nextUp)}</p>
              <p className="text-sm text-slate-500">{nextUp.typeName}</p>
              <p className="mt-2 font-mono text-xs">{nextUp.id}</p>
            </button>
          ) : <Empty>Keine weiteren Termine diese Woche.</Empty>}
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="mb-3 font-semibold">Wochenübersicht</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {days.map((d) => {
            const list = active.filter((a) => utcMsToZoned(a.startMs).date === d);
            return (
              <div key={d} className={`rounded-xl border p-2 ${d === today ? "border-brand-500 bg-brand-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-800"}`}>
                <p className="text-xs font-semibold text-slate-500">{weekdayShort(utcMsToZoned(zonedToUtcMs(d, "12:00")).weekday)} {d.slice(8)}.{d.slice(5, 7)}.</p>
                <p className="text-xl font-bold">{list.length}</p>
                <ul className="mt-1 space-y-1">
                  {list.slice(0, 4).map((a) => (
                    <li key={a.id}>
                      <button onClick={() => setSel(a)} className="block w-full truncate rounded px-1 text-left text-xs hover:bg-white dark:hover:bg-slate-700" style={{ borderLeft: `3px solid ${calMap[a.calendarId]?.color ?? "#999"}` }}>
                        {utcMsToZoned(a.startMs).time} {nameOf(a)}
                      </button>
                    </li>
                  ))}
                  {list.length > 4 && <li className="text-xs text-slate-500">+{list.length - 4} weitere</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </Card>
      {sel && <AppointmentModal appointment={sel} calendars={cals.data} types={types.data} persons={persons.data} onClose={() => setSel(null)} />}
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
    </Card>
  );
}

function Row({ a, color, onClick }: { a: Appointment; color?: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
        <span className="h-9 w-1.5 rounded-full" style={{ background: color ?? "#999" }} />
        <span className="w-14 font-bold">{utcMsToZoned(a.startMs).time}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{nameOf(a)}</span>
          <span className="block truncate text-xs text-slate-500">{a.typeName} · {a.durationMin} Min.</span>
        </span>
        <StatusBadge status={a.status} />
      </button>
    </li>
  );
}

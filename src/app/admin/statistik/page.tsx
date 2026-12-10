"use client";
import { useMemo, useState } from "react";
import { useAppointmentsRange, useCalendars } from "@/components/data";
import { Card, PageTitle, Spinner } from "@/components/ui";
import { addDays, todayStr, utcMsToZoned, weekdayShort, zonedToUtcMs } from "@/lib/time";
import { STATUS_LABEL, STATUS_LIST } from "@/lib/types";

function Bars({ items }: { items: { label: string; value: number; color?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-1.5">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2 text-sm">
          <span className="w-28 shrink-0 truncate">{i.label}</span>
          <span className="h-4 flex-1 rounded bg-slate-100 dark:bg-slate-800"><span className="block h-4 rounded" style={{ width: `${(i.value / max) * 100}%`, background: i.color ?? "#1656f0" }} /></span>
          <span className="w-8 text-right font-semibold">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default function StatistikPage() {
  const [days, setDays] = useState(90);
  const today = todayStr();
  const appts = useAppointmentsRange(zonedToUtcMs(addDays(today, -days), "00:00"), zonedToUtcMs(addDays(today, 1), "00:00"));
  const cals = useCalendars();
  const s = useMemo(() => {
    const d = appts.data;
    const byStatus = STATUS_LIST.map((st) => ({ label: STATUS_LABEL[st], value: d.filter((a) => a.status === st).length }));
    const real = d.filter((a) => a.status !== "abgesagt");
    const wd = [1, 2, 3, 4, 5, 6, 0].map((w) => ({ label: weekdayShort(w), value: real.filter((a) => utcMsToZoned(a.startMs).weekday === w).length }));
    const hours = Array.from({ length: 13 }, (_, i) => 7 + i).map((h) => ({ label: `${String(h).padStart(2, "0")}:00`, value: real.filter((a) => Math.floor(utcMsToZoned(a.startMs).minutesOfDay / 60) === h).length }));
    const typeCount = new Map<string, number>();
    real.forEach((a) => typeCount.set(a.typeName || "ohne", (typeCount.get(a.typeName || "ohne") ?? 0) + 1));
    const byType = [...typeCount].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
    const byCal = cals.data.map((c) => ({ label: c.name, value: real.filter((a) => a.calendarId === c.id).length, color: c.color }));
    const finished = d.filter((a) => a.status === "erschienen" || a.status === "abgeschlossen").length;
    const noShowBase = d.filter((a) => a.endMs < Date.now() && a.status !== "abgesagt").length;
    return { total: d.length, cancelled: d.filter((a) => a.status === "abgesagt").length, online: real.filter((a) => a.source === "public").length, minutes: real.reduce((n, a) => n + a.durationMin, 0), byStatus, wd, hours, byType, byCal, attendance: noShowBase ? Math.round((finished / noShowBase) * 100) : 0 };
  }, [appts.data, cals.data]);
  if (appts.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Statistik">
        <select className="input !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[30, 90, 180, 365].map((n) => <option key={n} value={n}>Letzte {n} Tage</option>)}
        </select>
      </PageTitle>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[["Termine gesamt", s.total], ["Davon online gebucht", s.online], ["Abgesagt", s.cancelled], ["Gebuchte Stunden", Math.round((s.minutes / 60) * 10) / 10], ["Erscheinungsquote", `${s.attendance} %`]].map(([l, v]) => (
          <Card key={String(l)}><p className="text-xs font-semibold uppercase text-slate-500">{l}</p><p className="mt-1 text-3xl font-bold">{v}</p></Card>
        ))}
      </div>
      <p className="mb-4 text-xs text-slate-500">Erscheinungsquote = Termine mit Status „Erschienen“ oder „Abgeschlossen“ im Verhältnis zu allen bereits vergangenen, nicht abgesagten Terminen. Sie ist nur aussagekräftig, wenn der Status gepflegt wird.</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Nach Status</h2><Bars items={s.byStatus} /></Card>
        <Card><h2 className="mb-3 font-semibold">Nach Terminart</h2><Bars items={s.byType} /></Card>
        <Card><h2 className="mb-3 font-semibold">Nach Wochentag</h2><Bars items={s.wd} /></Card>
        <Card><h2 className="mb-3 font-semibold">Nach Uhrzeit</h2><Bars items={s.hours} /></Card>
        <Card><h2 className="mb-3 font-semibold">Nach Kalender</h2><Bars items={s.byCal} /></Card>
      </div>
    </>
  );
}

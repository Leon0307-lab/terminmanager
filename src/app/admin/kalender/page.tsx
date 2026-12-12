"use client";
import { DragEvent, useMemo, useState } from "react";
import { AppointmentModal, nameOf } from "@/components/AppointmentModal";
import { useAppointmentsRange, useCalendars, usePersons, useTypes } from "@/components/data";
import { PageTitle, Spinner, cx, useToast } from "@/components/ui";
import { dayOverviewPdf } from "@/lib/admin-docs";
import { updateAppointment } from "@/lib/db";
import { errMsg, openPdf } from "@/lib/util";
import { holidayOn } from "@/lib/holidays";
import { addDays, addMonths, formatDateDe, monthName, startOfMonth, startOfWeek, todayStr, utcMsToZoned, weekdayLong, weekdayOf, zonedToUtcMs } from "@/lib/time";
import type { Appointment } from "@/lib/types";

type View = "day" | "week" | "month";
const HOUR_FROM = 7;
const HOUR_TO = 20;
const PX_PER_MIN = 0.9;

export default function KalenderPage() {
  const toast = useToast();
  const [view, setView] = useState<View>("week");
  const [date, setDate] = useState(todayStr());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<Appointment | null>(null);
  const [create, setCreate] = useState<{ date: string; time: string } | null>(null);
  const cals = useCalendars();
  const types = useTypes();
  const persons = usePersons();

  const range = useMemo(() => {
    if (view === "day") return { start: date, days: 1 };
    if (view === "week") return { start: startOfWeek(date), days: 7 };
    const s = startOfWeek(startOfMonth(date));
    return { start: s, days: 42 };
  }, [view, date]);
  const from = zonedToUtcMs(range.start, "00:00");
  const to = zonedToUtcMs(addDays(range.start, range.days), "00:00");
  const appts = useAppointmentsRange(from, to);
  const calMap = useMemo(() => Object.fromEntries(cals.data.map((c) => [c.id, c])), [cals.data]);
  const visible = appts.data.filter((a) => !hidden.has(a.calendarId) && a.status !== "abgesagt");
  const today = todayStr();

  function step(dir: 1 | -1) {
    setDate(view === "month" ? addMonths(date, dir) : addDays(date, dir * (view === "week" ? 7 : 1)));
  }
  const title = view === "month" ? `${monthName(Number(date.slice(5, 7)) - 1)} ${date.slice(0, 4)}` : view === "week" ? `${formatDateDe(range.start)} – ${formatDateDe(addDays(range.start, 6))}` : `${weekdayLong(weekdayOf(date))}, ${formatDateDe(date)}`;

  // Drag-and-drop: Termin auf anderen Tag/Zeit ziehen
  async function drop(e: DragEvent, day: string, minutes?: number) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    const a = appts.data.find((x) => x.id === id);
    if (!a) return;
    const z = utcMsToZoned(a.startMs);
    let time = z.time;
    if (minutes !== undefined) {
      const m = Math.round(minutes / 15) * 15;
      time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    }
    const startMs = zonedToUtcMs(day, time);
    if (startMs === a.startMs) return;
    if (!confirm(`„${nameOf(a)}“ verschieben auf ${formatDateDe(day)}, ${time} Uhr?${a.phone ? "\nBitte den Kunden selbst informieren (Tel. " + a.phone + ")." : ""}`)) return;
    try {
      await updateAppointment(a.key, { startMs });
      toast("Termin verschoben.");
    } catch (err) {
      toast(errMsg(err), "error");
    }
  }
  const allow = (e: DragEvent) => e.preventDefault();

  if (cals.loading) return <Spinner />;
  const timeGrid = view !== "month";
  const dayList = Array.from({ length: range.days }, (_, i) => addDays(range.start, i));

  return (
    <>
      <PageTitle title="Kalender">
        <button className="btn-secondary" onClick={() => openPdf(() => dayOverviewPdf(date), `Tagesuebersicht-${date}.pdf`).catch((e) => toast(errMsg(e), "error"))}>🖨️ Tagesübersicht</button>
        <button className="btn-primary" onClick={() => setCreate({ date, time: "09:00" })}>+ Neuer Termin</button>
      </PageTitle>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700">
          {(["day", "week", "month"] as View[]).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cx("px-3 py-1.5 text-sm font-medium", view === v ? "bg-brand-600 text-white" : "bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700")}>{v === "day" ? "Tag" : v === "week" ? "Woche" : "Monat"}</button>
          ))}
        </div>
        <button className="btn-secondary px-3" onClick={() => step(-1)} aria-label="Zurück">‹</button>
        <button className="btn-secondary" onClick={() => setDate(today)}>Heute</button>
        <button className="btn-secondary px-3" onClick={() => step(1)} aria-label="Weiter">›</button>
        <input type="date" className="input !w-auto" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span className="font-semibold">{title}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {cals.data.map((c) => (
            <button key={c.id} onClick={() => setHidden((h) => { const n = new Set(h); n.has(c.id) ? n.delete(c.id) : n.add(c.id); return n; })} className={cx("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold", hidden.has(c.id) ? "opacity-40" : "")} style={{ borderColor: c.color }}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.name}
            </button>
          ))}
        </div>
      </div>
      {appts.error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{appts.error}</p>}

      {timeGrid ? (
        <div className="card overflow-x-auto !p-0">
          <div className="min-w-[640px]">
            <div className="grid border-b border-slate-200 dark:border-slate-800" style={{ gridTemplateColumns: `48px repeat(${range.days}, 1fr)` }}>
              <span />
              {dayList.map((d) => (
                <button key={d} onClick={() => { setDate(d); setView("day"); }} className={cx("px-1 py-2 text-center text-xs font-semibold", d === today && "text-brand-600", holidayOn(d) && "bg-amber-50 dark:bg-amber-500/10")} title={holidayOn(d)?.name}>
                  {weekdayLong(weekdayOf(d)).slice(0, 2)} {d.slice(8)}.{d.slice(5, 7)}.{holidayOn(d) && " 🎌"}
                </button>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: `48px repeat(${range.days}, 1fr)` }}>
              <div>
                {Array.from({ length: HOUR_TO - HOUR_FROM }, (_, i) => (
                  <div key={i} className="pr-1 text-right text-[10px] text-slate-500" style={{ height: 60 * PX_PER_MIN }}>{String(HOUR_FROM + i).padStart(2, "0")}:00</div>
                ))}
              </div>
              {dayList.map((d) => (
                <div
                  key={d}
                  className="relative border-l border-slate-100 dark:border-slate-800"
                  style={{ height: (HOUR_TO - HOUR_FROM) * 60 * PX_PER_MIN }}
                  onDragOver={allow}
                  onDrop={(e) => drop(e, d, HOUR_FROM * 60 + (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX_PER_MIN)}
                  onDoubleClick={(e) => {
                    const m = Math.round((HOUR_FROM * 60 + (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX_PER_MIN) / 15) * 15;
                    setCreate({ date: d, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` });
                  }}
                >
                  {Array.from({ length: HOUR_TO - HOUR_FROM }, (_, i) => <div key={i} className="border-t border-slate-100 dark:border-slate-800" style={{ height: 60 * PX_PER_MIN }} />)}
                  {visible.filter((a) => utcMsToZoned(a.startMs).date === d).map((a) => {
                    const z = utcMsToZoned(a.startMs);
                    const top = (z.minutesOfDay - HOUR_FROM * 60) * PX_PER_MIN;
                    const c = calMap[a.calendarId]?.color ?? "#64748b";
                    return (
                      <button
                        key={a.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                        onClick={(e) => { e.stopPropagation(); setEdit(a); }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="absolute inset-x-0.5 overflow-hidden rounded-md px-1.5 py-0.5 text-left text-[11px] leading-tight text-white shadow-sm"
                        style={{ top: Math.max(0, top), height: Math.max(18, a.durationMin * PX_PER_MIN - 1), background: c, opacity: a.status === "gebucht" ? 0.78 : 1 }}
                        title={`${z.time} ${nameOf(a)} (${a.id})`}
                      >
                        <b>{z.time}</b> {nameOf(a)}
                        <span className="block opacity-80">{a.typeName}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <p className="border-t border-slate-100 p-2 text-xs text-slate-500 dark:border-slate-800">Doppelklick auf eine freie Stelle legt einen Termin an · Termine lassen sich per Drag-and-drop verschieben.</p>
        </div>
      ) : (
        <div className="card !p-0">
          <div className="grid grid-cols-7 border-b border-slate-200 text-center text-xs font-semibold text-slate-500 dark:border-slate-800">
            {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <span key={d} className="py-2">{d}</span>)}
          </div>
          <div className="grid grid-cols-7">
            {dayList.map((d) => {
              const list = visible.filter((a) => utcMsToZoned(a.startMs).date === d);
              const inMonth = d.slice(0, 7) === date.slice(0, 7);
              return (
                <div key={d} onDragOver={allow} onDrop={(e) => drop(e, d)} className={cx("min-h-[92px] border-b border-l border-slate-100 p-1 dark:border-slate-800", !inMonth && "bg-slate-50/60 opacity-60 dark:bg-slate-900/60", holidayOn(d) && "bg-amber-50 dark:bg-amber-500/10")} title={holidayOn(d)?.name}>
                  <button onClick={() => { setDate(d); setView("day"); }} className={cx("mb-0.5 text-xs font-semibold", d === today && "rounded-full bg-brand-600 px-1.5 text-white")}>{Number(d.slice(8))}</button>
                  {list.slice(0, 3).map((a) => (
                    <button key={a.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)} onClick={() => setEdit(a)} className="mb-0.5 block w-full truncate rounded px-1 text-left text-[11px] text-white" style={{ background: calMap[a.calendarId]?.color ?? "#64748b" }}>
                      {utcMsToZoned(a.startMs).time} {nameOf(a)}
                    </button>
                  ))}
                  {list.length > 3 && <button className="text-[11px] text-slate-500" onClick={() => { setDate(d); setView("day"); }}>+{list.length - 3} weitere</button>}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {(edit || create) && <AppointmentModal appointment={edit} defaults={create ?? undefined} calendars={cals.data} types={types.data} persons={persons.data} onClose={() => { setEdit(null); setCreate(null); }} />}
    </>
  );
}

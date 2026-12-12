import { holidayOn } from "./holidays";
import { addDays, diffDays, timeToMinutes, todayStr, utcMsToZoned, zonedToUtcMs } from "./time";
import type { AvailabilityConfig, Block } from "./types";

export interface Interval {
  startMs: number;
  endMs: number;
}

/** Raster der Terminsperren: 15 Minuten. Start und Dauer jedes Termins sind Vielfache davon. */
export const LOCK_UNIT_MS = 15 * 60 * 1000;

export const DEFAULT_AVAILABILITY: AvailabilityConfig = {
  timezone: "Europe/Berlin",
  weekly: {
    "0": [],
    "1": [{ from: "09:00", to: "12:00" }, { from: "13:00", to: "17:00" }],
    "2": [{ from: "09:00", to: "12:00" }, { from: "13:00", to: "17:00" }],
    "3": [{ from: "09:00", to: "12:00" }, { from: "13:00", to: "17:00" }],
    "4": [{ from: "09:00", to: "12:00" }, { from: "13:00", to: "17:00" }],
    "5": [{ from: "09:00", to: "12:00" }],
    "6": [],
  },
  breaks: [],
  blocks: [],
  useHolidays: true,
  minLeadMinutes: 120,
  maxAdvanceDays: 60,
  stepMinutes: 15,
  bufferMinutes: 0,
};

/** Zieht cut von allen Intervallen ab. */
export function subtractInterval(list: Interval[], cut: Interval): Interval[] {
  const out: Interval[] = [];
  for (const iv of list) {
    if (cut.endMs <= iv.startMs || cut.startMs >= iv.endMs) {
      out.push(iv);
      continue;
    }
    if (cut.startMs > iv.startMs) out.push({ startMs: iv.startMs, endMs: cut.startMs });
    if (cut.endMs < iv.endMs) out.push({ startMs: cut.endMs, endMs: iv.endMs });
  }
  return out;
}

function blockCovers(b: Block, date: string): boolean {
  return b.fromDate <= date && date <= b.toDate;
}

/** Freie Zeitfenster eines Tages nach Abzug von Pausen, Urlaub, Sperren und Feiertagen. */
export function windowsForDate(cfg: AvailabilityConfig, date: string): Interval[] {
  const tz = cfg.timezone;
  if (cfg.useHolidays && holidayOn(date)) return [];
  const weekday = utcMsToZoned(zonedToUtcMs(date, "12:00", tz), tz).weekday;
  const ranges = cfg.weekly[String(weekday)] ?? [];
  let windows: Interval[] = ranges
    .filter((r) => timeToMinutes(r.to) > timeToMinutes(r.from))
    .map((r) => ({ startMs: zonedToUtcMs(date, r.from, tz), endMs: zonedToUtcMs(date, r.to, tz) }));

  for (const br of cfg.breaks) {
    windows = subtractInterval(windows, { startMs: zonedToUtcMs(date, br.from, tz), endMs: zonedToUtcMs(date, br.to, tz) });
  }
  for (const b of cfg.blocks) {
    if (!blockCovers(b, date)) continue;
    if (b.fromTime && b.toTime) {
      windows = subtractInterval(windows, { startMs: zonedToUtcMs(date, b.fromTime, tz), endMs: zonedToUtcMs(date, b.toTime, tz) });
    } else {
      windows = subtractInterval(windows, { startMs: zonedToUtcMs(date, "00:00", tz), endMs: zonedToUtcMs(addDays(date, 1), "00:00", tz) });
    }
  }
  return windows.sort((a, b) => a.startMs - b.startMs);
}

/** Aufrunden auf das 15-Minuten-Raster (Sperreinheit). */
export function ceilToUnit(ms: number): number {
  return Math.ceil(ms / LOCK_UNIT_MS) * LOCK_UNIT_MS;
}

/** Ende inkl. Puffer, auf Schlosseinheiten aufgerundet. */
export function lockEnd(startMs: number, durationMin: number, bufferMin: number): number {
  return ceilToUnit(startMs + (durationMin + bufferMin) * 60000);
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export interface SlotInput {
  cfg: AvailabilityConfig;
  date: string;
  durationMin: number;
  /** Bereits belegte Intervalle (inkl. Puffer) des Kalenders. */
  busy: Interval[];
  nowMs: number;
}

export interface Slot {
  startMs: number;
  time: string;
}

function withinBookingHorizon(cfg: AvailabilityConfig, startMs: number, nowMs: number): boolean {
  if (startMs < nowMs + cfg.minLeadMinutes * 60000) return false;
  const today = todayStr(nowMs, cfg.timezone);
  const date = utcMsToZoned(startMs, cfg.timezone).date;
  return diffDays(today, date) <= cfg.maxAdvanceDays;
}

export function computeSlots({ cfg, date, durationMin, busy, nowMs }: SlotInput): Slot[] {
  const step = Math.max(5, cfg.stepMinutes);
  const slots: Slot[] = [];
  for (const w of windowsForDate(cfg, date)) {
    for (let s = w.startMs; s + durationMin * 60000 <= w.endMs; s += step * 60000) {
      if (!withinBookingHorizon(cfg, s, nowMs)) continue;
      const candidate: Interval = { startMs: s, endMs: lockEnd(s, durationMin, cfg.bufferMinutes) };
      if (busy.some((b) => overlaps(candidate, b))) continue;
      slots.push({ startMs: s, time: utcMsToZoned(s, cfg.timezone).time });
    }
  }
  return slots;
}

/** Prüft die Regeln (Zeitfenster, Vorlaufzeit, Horizont, Raster) ohne Belegung – für die öffentliche Buchung. */
export function isStartAllowed(cfg: AvailabilityConfig, startMs: number, durationMin: number, nowMs: number): boolean {
  const date = utcMsToZoned(startMs, cfg.timezone).date;
  return computeSlots({ cfg, date, durationMin, busy: [], nowMs }).some((s) => s.startMs === startMs);
}

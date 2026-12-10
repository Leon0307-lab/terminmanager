// Zeit-Helfer: alle Berechnungen laufen in der Zeitzone des Betriebs (Standard Europe/Berlin),
// unabhängig von der Zeitzone des Servers oder Browsers. Keine externen Bibliotheken.

export const TZ = "Europe/Berlin";

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string): Intl.DateTimeFormat {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    dtfCache.set(tz, f);
  }
  return f;
}

/** Versatz (Zeitzonen-Wanduhr minus UTC) in ms zum Zeitpunkt utcMs. */
export function tzOffsetMs(utcMs: number, tz: string = TZ): number {
  const base = Math.floor(utcMs / 1000) * 1000;
  const parts = dtf(tz).formatToParts(new Date(base));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - base;
}

/** Wanduhrzeit ("2026-12-24", "09:30") in der Zeitzone -> UTC-Millisekunden. */
export function zonedToUtcMs(date: string, time: string, tz: string = TZ): number {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off1 = tzOffsetMs(guess, tz);
  let t = guess - off1;
  const off2 = tzOffsetMs(t, tz);
  if (off2 !== off1) t = guess - off2;
  return t;
}

export interface Zoned {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  weekday: number; // 0 = Sonntag ... 6 = Samstag
  minutesOfDay: number;
}

export function utcMsToZoned(ms: number, tz: string = TZ): Zoned {
  const parts = dtf(tz).formatToParts(new Date(Math.floor(ms / 1000) * 1000));
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const time = `${get("hour")}:${get("minute")}`;
  return { date, time, weekday: weekdayOf(date), minutesOfDay: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last)));
  return dt.toISOString().slice(0, 10);
}

/** Montag der Woche, in der date liegt. */
export function startOfWeek(date: string): string {
  const wd = weekdayOf(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function startOfMonth(date: string): string {
  return date.slice(0, 8) + "01";
}

export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function todayStr(nowMs: number = Date.now(), tz: string = TZ): string {
  return utcMsToZoned(nowMs, tz).date;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const WEEKDAYS_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const WEEKDAYS_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

export const weekdayLong = (wd: number) => WEEKDAYS_LONG[wd];
export const weekdayShort = (wd: number) => WEEKDAYS_SHORT[wd];
export const monthName = (m0: number) => MONTHS[m0];

/** 24.12.2026 */
export function formatDateDe(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y}`;
}

/** Donnerstag, 24.12.2026 */
export function formatDateLongDe(date: string): string {
  return `${WEEKDAYS_LONG[weekdayOf(date)]}, ${formatDateDe(date)}`;
}

export function formatDateTimeDe(ms: number, tz: string = TZ): string {
  const z = utcMsToZoned(ms, tz);
  return `${formatDateDe(z.date)}, ${z.time} Uhr`;
}

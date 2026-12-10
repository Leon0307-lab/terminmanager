import { addDays, utcMsToZoned, zonedToUtcMs } from "./time";

export type Repeat = "weekly" | "biweekly" | "monthly";

/** Startzeitpunkte (UTC ms) einer Terminserie; die lokale Uhrzeit bleibt auch über Sommerzeit-Wechsel gleich. */
export function seriesStarts(firstStartMs: number, every: Repeat, count: number, tz: string): number[] {
  const first = utcMsToZoned(firstStartMs, tz);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    let date: string;
    if (every === "monthly") {
      const [y, , d] = first.date.split("-").map(Number);
      const m0 = Number(first.date.slice(5, 7)) - 1;
      const target = new Date(Date.UTC(y, m0 + i, 1));
      const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
      date = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
    } else {
      date = addDays(first.date, i * (every === "weekly" ? 7 : 14));
    }
    out.push(zonedToUtcMs(date, first.time, tz));
  }
  return out;
}

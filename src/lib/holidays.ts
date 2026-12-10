import { addDays } from "./time";

/** Ostersonntag (Gaußsche Osterformel, Anonymous Gregorian). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export interface Holiday {
  date: string;
  name: string;
}

/** Gesetzliche Feiertage in Nordrhein-Westfalen. */
export function holidaysNRW(year: number): Holiday[] {
  const easter = easterSunday(year);
  const y = String(year);
  return [
    { date: `${y}-01-01`, name: "Neujahr" },
    { date: addDays(easter, -2), name: "Karfreitag" },
    { date: addDays(easter, 1), name: "Ostermontag" },
    { date: `${y}-05-01`, name: "Tag der Arbeit" },
    { date: addDays(easter, 39), name: "Christi Himmelfahrt" },
    { date: addDays(easter, 50), name: "Pfingstmontag" },
    { date: addDays(easter, 60), name: "Fronleichnam" },
    { date: `${y}-10-03`, name: "Tag der Deutschen Einheit" },
    { date: `${y}-11-01`, name: "Allerheiligen" },
    { date: `${y}-12-25`, name: "1. Weihnachtstag" },
    { date: `${y}-12-26`, name: "2. Weihnachtstag" },
  ];
}

export function holidayOn(date: string): Holiday | undefined {
  const year = Number(date.slice(0, 4));
  return holidaysNRW(year).find((h) => h.date === date);
}

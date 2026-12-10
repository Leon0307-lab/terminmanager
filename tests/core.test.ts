import test from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, startOfWeek, utcMsToZoned, zonedToUtcMs, weekdayOf, diffDays } from "../src/lib/time";
import { holidaysNRW, easterSunday } from "../src/lib/holidays";
import { APPOINTMENT_ID_RE, newAppointmentId, newToken, isAppointmentId } from "../src/lib/ids";
import { computeSlots, DEFAULT_AVAILABILITY, isStartAllowed, lockEnd, overlaps, windowsForDate } from "../src/lib/slots";
import type { AvailabilityConfig } from "../src/lib/types";

test("Zeitzone: Winter (UTC+1) und Sommer (UTC+2)", () => {
  assert.equal(zonedToUtcMs("2026-12-15", "09:00"), Date.UTC(2026, 11, 15, 8, 0));
  assert.equal(zonedToUtcMs("2026-07-15", "09:00"), Date.UTC(2026, 6, 15, 7, 0));
  const z = utcMsToZoned(Date.UTC(2026, 6, 15, 7, 0));
  assert.deepEqual([z.date, z.time], ["2026-07-15", "09:00"]);
});

test("Zeitzone: Umstellung (29.03.2026 und 25.10.2026)", () => {
  // 29.03.2026: 02:00 -> 03:00; 10:00 Uhr ist schon Sommerzeit
  assert.equal(zonedToUtcMs("2026-03-29", "10:00"), Date.UTC(2026, 2, 29, 8, 0));
  assert.equal(zonedToUtcMs("2026-03-28", "10:00"), Date.UTC(2026, 2, 28, 9, 0));
  assert.equal(zonedToUtcMs("2026-10-25", "10:00"), Date.UTC(2026, 9, 25, 9, 0));
  // Rundreise
  for (const [d, t] of [["2026-03-29", "12:30"], ["2026-10-25", "08:15"], ["2026-12-31", "23:45"]]) {
    const z = utcMsToZoned(zonedToUtcMs(d, t));
    assert.deepEqual([z.date, z.time], [d, t]);
  }
});

test("Datumsrechnung", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(weekdayOf("2026-12-09"), 3); // Mittwoch
  assert.equal(startOfWeek("2026-12-09"), "2026-12-07");
  assert.equal(startOfWeek("2026-12-13"), "2026-12-07"); // Sonntag
  assert.equal(diffDays("2026-12-09", "2026-12-24"), 15);
});

test("Feiertage NRW 2026", () => {
  assert.equal(easterSunday(2026), "2026-04-05");
  const h = Object.fromEntries(holidaysNRW(2026).map((x) => [x.name, x.date]));
  assert.equal(h["Karfreitag"], "2026-04-03");
  assert.equal(h["Ostermontag"], "2026-04-06");
  assert.equal(h["Christi Himmelfahrt"], "2026-05-14");
  assert.equal(h["Pfingstmontag"], "2026-05-25");
  assert.equal(h["Fronleichnam"], "2026-06-04");
  assert.equal(h["2. Weihnachtstag"], "2026-12-26");
});

test("Termin-ID: Format, Eindeutigkeit", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 5000; i++) {
    const id = newAppointmentId();
    assert.match(id, APPOINTMENT_ID_RE);
    assert.ok(isAppointmentId(id));
    seen.add(id);
  }
  assert.equal(seen.size, 5000);
  assert.equal(newToken().length, 24);
  assert.ok(!isAppointmentId("TM-0OIL1111"));
});

const NOW = zonedToUtcMs("2026-12-09", "12:00");
const cfg: AvailabilityConfig = { ...DEFAULT_AVAILABILITY, minLeadMinutes: 120, maxAdvanceDays: 60, stepMinutes: 30, bufferMinutes: 0 };

test("Slots: Wochentag, Fenster, Raster", () => {
  const slots = computeSlots({ cfg, date: "2026-12-10", durationMin: 30, busy: [], nowMs: NOW }); // Donnerstag
  assert.equal(slots[0].time, "09:00");
  assert.equal(slots[slots.length - 1].time, "16:30");
  assert.ok(!slots.some((s) => s.time === "12:00" || s.time === "12:30"), "Lücke 12–13 Uhr");
  // Wochenende
  assert.equal(computeSlots({ cfg, date: "2026-12-12", durationMin: 30, busy: [], nowMs: NOW }).length, 0);
});

test("Slots: Termin darf nicht über das Fensterende hinausragen", () => {
  const slots = computeSlots({ cfg, date: "2026-12-10", durationMin: 60, busy: [], nowMs: NOW });
  assert.ok(slots.some((s) => s.time === "11:00"));
  assert.ok(!slots.some((s) => s.time === "11:30"));
  assert.ok(slots.some((s) => s.time === "16:00"));
  assert.ok(!slots.some((s) => s.time === "16:30"));
});

test("Slots: Belegung, Puffer und Überlappung", () => {
  const start = zonedToUtcMs("2026-12-10", "10:00");
  const busy = [{ startMs: start, endMs: lockEnd(start, 30, 0) }];
  const slots = computeSlots({ cfg, date: "2026-12-10", durationMin: 30, busy, nowMs: NOW });
  assert.ok(!slots.some((s) => s.time === "10:00"));
  assert.ok(slots.some((s) => s.time === "09:30"));
  assert.ok(slots.some((s) => s.time === "10:30"));
  // 60-Minuten-Termin um 09:30 würde 10:00 belegen -> nicht erlaubt
  const slots60 = computeSlots({ cfg, date: "2026-12-10", durationMin: 60, busy, nowMs: NOW });
  assert.ok(!slots60.some((s) => s.time === "09:30"));
  assert.ok(slots60.some((s) => s.time === "10:30"));
  // Puffer 15 Min
  const cfgBuf = { ...cfg, bufferMinutes: 15, stepMinutes: 15 };
  const busyBuf = [{ startMs: start, endMs: lockEnd(start, 30, 15) }];
  const slotsBuf = computeSlots({ cfg: cfgBuf, date: "2026-12-10", durationMin: 30, busy: busyBuf, nowMs: NOW });
  assert.ok(!slotsBuf.some((s) => s.time === "10:30"), "Puffer blockiert 10:30");
  assert.ok(slotsBuf.some((s) => s.time === "10:45"));
  assert.ok(!slotsBuf.some((s) => s.time === "09:45"), "neuer Termin 09:45–10:15 + Puffer kollidiert");
  assert.ok(slotsBuf.some((s) => s.time === "09:15"));
});

test("Slots: Vorlaufzeit und maximale Vorausbuchung", () => {
  const tooSoon = computeSlots({ cfg, date: "2026-12-09", durationMin: 30, busy: [], nowMs: NOW });
  assert.ok(tooSoon.every((s) => s.startMs >= NOW + 120 * 60000));
  assert.ok(tooSoon.some((s) => s.time === "14:00"));
  assert.ok(!tooSoon.some((s) => s.time === "13:30"));
  assert.equal(computeSlots({ cfg, date: "2027-03-01", durationMin: 30, busy: [], nowMs: NOW }).length, 0);
});

test("Slots: Feiertag, Urlaub, Sperrzeit, Pause", () => {
  assert.equal(computeSlots({ cfg, date: "2026-12-25", durationMin: 30, busy: [], nowMs: NOW }).length, 0);
  const withBlocks: AvailabilityConfig = {
    ...cfg,
    blocks: [
      { id: "a", type: "urlaub", fromDate: "2026-12-14", toDate: "2026-12-18" },
      { id: "b", type: "sperre", fromDate: "2026-12-10", toDate: "2026-12-10", fromTime: "14:00", toTime: "15:00" },
    ],
    breaks: [{ from: "10:00", to: "10:30" }],
  };
  assert.equal(computeSlots({ cfg: withBlocks, date: "2026-12-15", durationMin: 30, busy: [], nowMs: NOW }).length, 0);
  const s = computeSlots({ cfg: withBlocks, date: "2026-12-10", durationMin: 30, busy: [], nowMs: NOW }).map((x) => x.time);
  assert.ok(!s.includes("10:00") && !s.includes("14:00") && !s.includes("14:30"));
  assert.ok(s.includes("10:30") && s.includes("15:00"));
});

test("isStartAllowed prüft Regeln für die öffentliche Buchung", () => {
  const ok = zonedToUtcMs("2026-12-10", "09:00");
  assert.ok(isStartAllowed(cfg, ok, 30, NOW));
  assert.ok(!isStartAllowed(cfg, zonedToUtcMs("2026-12-10", "09:10"), 30, NOW), "nicht im Raster");
  assert.ok(!isStartAllowed(cfg, zonedToUtcMs("2026-12-10", "12:00"), 30, NOW), "in der Mittagslücke");
  assert.ok(!isStartAllowed(cfg, zonedToUtcMs("2026-12-12", "10:00"), 30, NOW), "Samstag");
  assert.ok(!isStartAllowed(cfg, zonedToUtcMs("2026-12-08", "10:00"), 30, NOW), "Vergangenheit");
});

test("Intervall-Überlappung", () => {
  assert.ok(overlaps({ startMs: 0, endMs: 10 }, { startMs: 5, endMs: 15 }));
  assert.ok(!overlaps({ startMs: 0, endMs: 10 }, { startMs: 10, endMs: 20 }));
});

test("windowsForDate liefert Sommerzeit-korrekte Fenster", () => {
  const w = windowsForDate(cfg, "2026-07-15");
  assert.equal(w[0].startMs, Date.UTC(2026, 6, 15, 7, 0));
});

import { seriesStarts } from "../src/lib/series";

test("Terminserien: Uhrzeit bleibt lokal gleich, Monatsende wird begrenzt", () => {
  const first = zonedToUtcMs("2026-10-22", "10:00");
  const weekly = seriesStarts(first, "weekly", 3, "Europe/Berlin").map((ms) => utcMsToZoned(ms));
  assert.deepEqual(weekly.map((z) => [z.date, z.time]), [["2026-10-22", "10:00"], ["2026-10-29", "10:00"], ["2026-11-05", "10:00"]]);
  // über die Zeitumstellung am 25.10.2026 hinweg
  assert.equal(seriesStarts(first, "weekly", 2, "Europe/Berlin")[1], Date.UTC(2026, 9, 29, 9, 0));
  const monthly = seriesStarts(zonedToUtcMs("2026-01-31", "09:00"), "monthly", 3, "Europe/Berlin").map((ms) => utcMsToZoned(ms).date);
  assert.deepEqual(monthly, ["2026-01-31", "2026-02-28", "2026-03-31"]);
  const bi = seriesStarts(first, "biweekly", 2, "Europe/Berlin").map((ms) => utcMsToZoned(ms).date);
  assert.deepEqual(bi, ["2026-10-22", "2026-11-05"]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { buildBookingPosterPdf, buildDayOverviewPdf, buildSlipPdf, safeText, wrapText } from "../src/lib/pdf";
import { zonedToUtcMs } from "../src/lib/time";
import type { Appointment } from "../src/lib/types";
import { StandardFonts } from "pdf-lib";

async function save(name: string, bytes: Uint8Array) {
  // Optional: PDF_OUT_DIR=./tmp npm test  -> legt die erzeugten PDFs zur Sichtprüfung ab
  if (process.env.PDF_OUT_DIR) await (await import("node:fs/promises")).writeFile(`${process.env.PDF_OUT_DIR}/${name}.pdf`, bytes);
}

const ctx = {
  business: { businessName: "Avdija IT & Digitalservice", address: "Am Brinkhof 2, 33813 Oerlinghausen", phone: "0172 7853555", email: "kontakt@example.de", website: "", icsToken: "" },
  appUrl: "https://termine.example.de",
  tz: "Europe/Berlin",
  calendars: { c1: { id: "c1", name: "Beruflich", kind: "beruflich" as const, color: "#1656f0", bookable: true, slug: "abc", ownerUid: null, memberUids: [], createdAt: 0 } },
};

function appt(n: number, over: Partial<Appointment> = {}): Appointment {
  const startMs = zonedToUtcMs("2026-12-15", `${String(9 + n).padStart(2, "0")}:00`);
  return {
    id: `TM-7K4Q9X2${"MNPQRST"[n % 7]}`, calendarId: "c1", typeId: "t1", typeName: "Beratung", title: "", startMs, endMs: startMs + 30 * 60000,
    lockEndMs: startMs + 30 * 60000, durationMin: 30, status: "bestaetigt", firstName: "Müller-Lüdenscheidt", lastName: "Özdemir", phone: "+49 172 7853555",
    email: "max.mustermann@example.de", reason: "Ich brauche Hilfe bei der Einrichtung meines Netzwerks, WLAN und Drucker. Außerdem Fragen zu Backups – Danke! 日本語", notes: "intern",
    personId: null, source: "public", seriesId: null, cancelToken: "tok123", createdAt: Date.now(), updatedAt: Date.now(), ...over,
  };
}

test("Terminzettel-PDF: eine A4-Seite je Termin", async () => {
  const bytes = await buildSlipPdf([appt(0), appt(1, { status: "abgesagt" })], ctx);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 0.1 && Math.abs(height - 841.89) < 0.1);
  await save("slip", bytes);
});

test("Tagesübersicht mit Seitenumbruch", async () => {
  const list = Array.from({ length: 40 }, (_, i) => appt(i % 8, { id: `TM-A2B3C4D${"EFGHJKMN"[i % 8]}`, startMs: zonedToUtcMs("2026-12-15", "08:00") + i * 900000, status: i === 3 ? "abgesagt" : "gebucht" }));
  const bytes = await buildDayOverviewPdf("2026-12-15", list, ctx);
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() >= 3);
  await save("day", bytes);
  const empty = await PDFDocument.load(await buildDayOverviewPdf("2026-12-16", [], ctx));
  assert.equal(empty.getPageCount(), 1);
});

test("Buchungs-Aushang", async () => {
  const bytes = await buildBookingPosterPdf("https://termine.example.de/buchen?k=abcdefghij", "Beruflich", ctx);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
  await save("poster", bytes);
});

test("safeText und wrapText", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  assert.equal(safeText(font, "Größe – 5 € 日本"), "Größe – 5 € ??");
  const lines = wrapText(font, "Dies ist ein längerer Text der umgebrochen werden muss", 11, 120);
  assert.ok(lines.length > 2);
  assert.ok(lines.every((l) => font.widthOfTextAtSize(l, 11) <= 120));
  assert.ok(wrapText(font, "A".repeat(200), 11, 100).every((l) => font.widthOfTextAtSize(l, 11) <= 100));
});

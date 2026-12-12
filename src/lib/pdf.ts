import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { code128Bars } from "./code128";
import { LOGO_ASPECT, LOGO_JPG_BASE64 } from "./logo-data";
import { qrMatrix } from "./qr";
import { formatDateLongDe, formatDateTimeDe, utcMsToZoned, weekdayLong } from "./time";
import type { Appointment, BusinessSettings, CalendarDoc } from "./types";
import { STATUS_LABEL } from "./types";

// Layout in PDF-Punkten (1 pt = 1/72 Zoll). A4 = 595.28 x 841.89 pt.
export const A4: [number, number] = [595.28, 841.89];
const MARGIN = 42;
const NAVY = rgb(0.043, 0.071, 0.125);
const BLUE = rgb(0.086, 0.337, 0.941);
const GREY = rgb(0.4, 0.43, 0.48);
const LIGHT = rgb(0.94, 0.96, 0.99);
const BLACK = rgb(0, 0, 0);
const BARCODE_BOTTOM = 112;

export interface PdfContext {
  business: BusinessSettings;
  appUrl: string;
  tz: string;
  calendars?: Record<string, CalendarDoc>;
}

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  mono: PDFFont;
}

async function setup(): Promise<{ doc: PDFDocument; fonts: Fonts; logo: Awaited<ReturnType<PDFDocument["embedJpg"]>> }> {
  const doc = await PDFDocument.create();
  doc.setCreator("Terminmanager");
  doc.setProducer("Terminmanager");
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.CourierBold),
  };
  const logo = await doc.embedJpg(Uint8Array.from(atob(LOGO_JPG_BASE64), (c) => c.charCodeAt(0)));
  return { doc, fonts, logo };
}

/** Ersetzt Zeichen, die die Standardschrift (WinAnsi) nicht darstellen kann. */
export function safeText(font: PDFFont, text: string): string {
  let out = "";
  for (const ch of text.replace(/[\r\n\t]+/g, " ")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

/** Kürzt einen Text mit Auslassungszeichen auf die verfügbare Breite. */
export function fit(font: PDFFont, s: string, size: number, maxWidth: number): string {
  let t = safeText(font, s);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = safeText(font, paragraph).split(" ").filter(Boolean);
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) {
        line = test;
      } else {
        if (line) lines.push(line);
        // sehr lange Wörter hart umbrechen
        let rest = w;
        while (font.widthOfTextAtSize(rest, size) > maxWidth) {
          let cut = rest.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
    }
    lines.push(line);
  }
  return lines;
}

function text(page: PDFPage, s: string, x: number, y: number, font: PDFFont, size: number, color = NAVY) {
  page.drawText(safeText(font, s), { x, y, size, font, color });
}

function textRight(page: PDFPage, s: string, xRight: number, y: number, font: PDFFont, size: number, color = NAVY) {
  const t = safeText(font, s);
  page.drawText(t, { x: xRight - font.widthOfTextAtSize(t, size), y, size, font, color });
}

function textCenter(page: PDFPage, s: string, xCenter: number, y: number, font: PDFFont, size: number, color = NAVY) {
  const t = safeText(font, s);
  page.drawText(t, { x: xCenter - font.widthOfTextAtSize(t, size) / 2, y, size, font, color });
}

/** Zeichnet einen QR-Code als Vektorgrafik (inkl. Ruhezone von 4 Modulen). Gibt die Gesamtgröße zurück. */
export function drawQr(page: PDFPage, data: string, x: number, yBottom: number, size: number): void {
  const m = qrMatrix(data);
  const quiet = 4;
  const modules = m.size + quiet * 2;
  const unit = size / modules;
  page.drawRectangle({ x, y: yBottom, width: size, height: size, color: rgb(1, 1, 1) });
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.dark[r * m.size + c]) continue;
      page.drawRectangle({
        x: x + (c + quiet) * unit,
        y: yBottom + size - (r + quiet + 1) * unit,
        width: unit + 0.05, // minimal überlappen, damit keine Haarlinien entstehen
        height: unit + 0.05,
        color: BLACK,
      });
    }
  }
}

/** Zeichnet einen Code-128-Barcode mit Ruhezonen; Rückgabe: tatsächliche Breite. */
export function drawBarcode(
  page: PDFPage,
  value: string,
  x: number,
  yBottom: number,
  width: number,
  height: number,
): void {
  const { bars, totalModules } = code128Bars(value);
  const quiet = 10; // Module
  const unit = width / (totalModules + quiet * 2);
  page.drawRectangle({ x, y: yBottom, width, height, color: rgb(1, 1, 1) });
  for (const b of bars) {
    page.drawRectangle({
      x: x + (quiet + b.x) * unit,
      y: yBottom,
      width: b.w * unit,
      height,
      color: BLACK,
    });
  }
}

function drawLogo(page: PDFPage, logo: Awaited<ReturnType<PDFDocument["embedJpg"]>>, x: number, yTop: number, width: number) {
  const height = width / LOGO_ASPECT;
  page.drawImage(logo, { x, y: yTop - height, width, height });
  return height;
}

export function appointmentUrl(ctx: PdfContext, a: Pick<Appointment, "key">): string {
  return `${ctx.appUrl}/termin/?k=${encodeURIComponent(a.key)}`;
}

function drawSlip(page: PDFPage, a: Appointment, ctx: PdfContext, f: Fonts, logo: Awaited<ReturnType<PDFDocument["embedJpg"]>>) {
  const [W, H] = A4;
  const right = W - MARGIN;
  const start = utcMsToZoned(a.startMs, ctx.tz);
  const end = utcMsToZoned(a.endMs, ctx.tz);

  // Kopf
  const logoW = 150;
  const logoH = drawLogo(page, logo, MARGIN, H - MARGIN + 6, logoW);
  const b = ctx.business;
  let ty = H - MARGIN - 8;
  textRight(page, b.businessName, right, ty, f.bold, 11);
  for (const line of [b.address, b.phone && `Tel. ${b.phone}`, b.email, b.website].filter(Boolean) as string[]) {
    ty -= 13;
    textRight(page, line, right, ty, f.regular, 9, GREY);
  }
  const headBottom = H - MARGIN + 6 - logoH;
  page.drawRectangle({ x: MARGIN, y: headBottom - 14, width: W - 2 * MARGIN, height: 3, color: BLUE });

  // Titel
  let y = headBottom - 56;
  text(page, "TERMINBESTÄTIGUNG", MARGIN, y, f.bold, 24);
  y -= 18;
  const cancelled = a.status === "abgesagt";
  text(
    page,
    cancelled ? "Dieser Termin wurde abgesagt und ist nicht mehr gültig." : "Bitte ausgedruckt oder digital zum Termin mitbringen.",
    MARGIN,
    y,
    f.regular,
    10.5,
    cancelled ? rgb(0.75, 0.1, 0.1) : GREY,
  );

  // Termin-ID-Box
  y -= 24;
  const boxH = 74;
  page.drawRectangle({ x: MARGIN, y: y - boxH, width: W - 2 * MARGIN, height: boxH, color: LIGHT, borderColor: BLUE, borderWidth: 1.2 });
  text(page, "TERMIN-ID", MARGIN + 16, y - 20, f.bold, 9, BLUE);
  const idSize = 34;
  const idText = a.id;
  text(page, idText, MARGIN + 16, y - 56, f.mono, idSize);
  textRight(page, STATUS_LABEL[a.status].toUpperCase(), right - 16, y - 20, f.bold, 9, cancelled ? rgb(0.75, 0.1, 0.1) : BLUE);
  y -= boxH + 26;

  // Details (links) und QR-Code (rechts)
  const qrSize = 170;
  const qrX = right - qrSize;
  const qrTop = y;
  drawQr(page, appointmentUrl(ctx, a), qrX, qrTop - qrSize, qrSize);
  textCenter(page, "QR-Code scannen:", qrX + qrSize / 2, qrTop - qrSize - 14, f.bold, 9.5);
  textCenter(page, "Termin ansehen oder absagen", qrX + qrSize / 2, qrTop - qrSize - 26, f.regular, 9, GREY);

  const labelX = MARGIN;
  const valueX = MARGIN + 82;
  const valueW = qrX - 24 - valueX;
  const rows: [string, string][] = [
    ["Datum", formatDateLongDe(start.date)],
    ["Uhrzeit", `${start.time} – ${end.time} Uhr`],
    ["Dauer", `${a.durationMin} Minuten`],
    ["Terminart", a.typeName || a.title || "-"],
  ];
  const cal = ctx.calendars?.[a.calendarId];
  if (cal) rows.push(["Kalender", cal.name]);
  const fullName = `${a.firstName} ${a.lastName}`.trim();
  if (fullName) rows.push(["Name", fullName]);
  if (a.phone) rows.push(["Telefon", a.phone]);
  if (a.email) rows.push(["E-Mail", a.email]);
  if (a.reason) rows.push(["Anliegen", a.reason]);
  if (ctx.business.address) rows.push(["Ort", ctx.business.address]);

  let ry = y - 12;
  for (const [label, value] of rows) {
    // Platz bis zum Barcode-Bereich; lange Anliegen werden gekürzt, nichts überlappt.
    const room = Math.floor((ry - (BARCODE_BOTTOM + 118)) / 14);
    if (room < 1) break;
    let lines = wrapText(f.regular, value, 11, valueW);
    const maxLines = Math.min(label === "Anliegen" ? 5 : 3, room);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, "") + "…";
    }
    text(page, label, labelX, ry, f.bold, 9.5, GREY);
    lines.forEach((l, i) => text(page, l, valueX, ry - i * 14, f.regular, 11));
    ry -= Math.max(1, lines.length) * 14 + 7;
  }

  // Barcode
  const barcodeBottom = BARCODE_BOTTOM;
  const bcW = W - 2 * MARGIN;
  page.drawLine({ start: { x: MARGIN, y: barcodeBottom + 110 }, end: { x: right, y: barcodeBottom + 110 }, thickness: 0.6, color: rgb(0.8, 0.83, 0.88) });
  text(page, "BARCODE (CODE 128) – ZUM SCANNEN AM EMPFANG", MARGIN, barcodeBottom + 94, f.bold, 8.5, GREY);
  drawBarcode(page, a.id, MARGIN, barcodeBottom + 22, bcW, 62);
  textCenter(page, a.id, W / 2, barcodeBottom + 6, f.mono, 14);

  // Hinweise
  const hints = [
    "Bitte erscheinen Sie 5 bis 10 Minuten vor Terminbeginn und halten Sie diesen Zettel bereit.",
    "Falls Sie verhindert sind, sagen Sie den Termin bitte rechtzeitig über den QR-Code oder telefonisch ab.",
  ];
  let hy = barcodeBottom - 18;
  for (const h of hints) {
    for (const [i, l] of wrapText(f.regular, h, 9.5, W - 2 * MARGIN - 12).entries()) {
      if (i === 0) text(page, "•", MARGIN, hy, f.regular, 9.5, BLUE);
      text(page, l, MARGIN + 12, hy, f.regular, 9.5, NAVY);
      hy -= 12.5;
    }
  }

  // Fuß
  page.drawLine({ start: { x: MARGIN, y: MARGIN + 14 }, end: { x: right, y: MARGIN + 14 }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
  const created = formatDateTimeDe(a.createdAt, ctx.tz);
  text(page, `${b.businessName} · ${b.address}`, MARGIN, MARGIN, f.regular, 8, GREY);
  textRight(page, `Erstellt: ${created} · ${a.source === "public" ? "Online gebucht" : "Intern erfasst"}`, right, MARGIN, f.regular, 8, GREY);
}

/** Ein oder mehrere Terminzettel (je ein A4-Blatt). */
export async function buildSlipPdf(appointments: Appointment[], ctx: PdfContext): Promise<Uint8Array> {
  const { doc, fonts, logo } = await setup();
  doc.setTitle(appointments.length === 1 ? `Terminbestätigung ${appointments[0].id}` : `Terminzettel (${appointments.length})`);
  for (const a of appointments) drawSlip(doc.addPage(A4), a, ctx, fonts, logo);
  return doc.save();
}

/** Tagesübersicht zum Ausdrucken: je Termin Zeit, Person, Termin-ID als Barcode. */
export async function buildDayOverviewPdf(date: string, appointments: Appointment[], ctx: PdfContext): Promise<Uint8Array> {
  const { doc, fonts: f, logo } = await setup();
  doc.setTitle(`Tagesübersicht ${date}`);
  const [W, H] = A4;
  const right = W - MARGIN;
  const sorted = [...appointments].sort((a, b) => a.startMs - b.startMs);
  const [y, m, d] = date.split("-");
  const heading = `${weekdayLong(new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay())}, ${d}.${m}.${y}`;

  const rowH = 52;
  let page: PDFPage = doc.addPage(A4);
  let pageNo = 0;
  let cursor = 0;

  const header = () => {
    pageNo++;
    const logoH = drawLogo(page, logo, MARGIN, H - MARGIN + 6, 90);
    text(page, "TAGESÜBERSICHT", MARGIN + 110, H - MARGIN - 14, f.bold, 20);
    text(page, heading, MARGIN + 110, H - MARGIN - 34, f.regular, 12, GREY);
    textRight(page, `Seite ${pageNo}`, right, H - MARGIN - 14, f.regular, 9, GREY);
    textRight(page, `${sorted.filter((a) => a.status !== "abgesagt").length} Termine (ohne abgesagte)`, right, H - MARGIN - 28, f.regular, 9, GREY);
    const top = H - MARGIN + 6 - logoH - 14;
    page.drawRectangle({ x: MARGIN, y: top, width: W - 2 * MARGIN, height: 2.5, color: BLUE });
    // Spaltenköpfe
    const hy = top - 18;
    text(page, "ZEIT", MARGIN, hy, f.bold, 8, GREY);
    text(page, "PERSON / TERMINART", MARGIN + 62, hy, f.bold, 8, GREY);
    text(page, "KONTAKT", MARGIN + 222, hy, f.bold, 8, GREY);
    text(page, "TERMIN-ID (CODE 128)", MARGIN + 340, hy, f.bold, 8, GREY);
    textRight(page, "ERSCHIENEN", right, hy, f.bold, 8, GREY);
    cursor = hy - 10;
  };
  header();

  if (sorted.length === 0) text(page, "Keine Termine an diesem Tag.", MARGIN, cursor - 30, f.regular, 12, GREY);

  for (const a of sorted) {
    if (cursor - rowH < MARGIN + 30) {
      page = doc.addPage(A4);
      header();
    }
    const top = cursor;
    const s = utcMsToZoned(a.startMs, ctx.tz);
    const e = utcMsToZoned(a.endMs, ctx.tz);
    const cancelled = a.status === "abgesagt";
    const col = cancelled ? rgb(0.6, 0.62, 0.66) : NAVY;
    text(page, s.time, MARGIN, top - 18, f.bold, 13, col);
    text(page, `bis ${e.time}`, MARGIN, top - 30, f.regular, 8.5, GREY);
    const name = `${a.firstName} ${a.lastName}`.trim() || a.title || "(ohne Name)";
    text(page, fit(f.bold, name, 10.5, 150), MARGIN + 62, top - 16, f.bold, 10.5, col);
    text(page, fit(f.regular, a.typeName || "-", 9, 150), MARGIN + 62, top - 29, f.regular, 9, GREY);
    text(page, `${STATUS_LABEL[a.status]} · ${a.durationMin} Min.`, MARGIN + 62, top - 41, f.regular, 8, GREY);
    if (a.phone) text(page, fit(f.regular, a.phone, 9, 108), MARGIN + 222, top - 16, f.regular, 9, col);
    if (a.email) text(page, fit(f.regular, a.email, 8, 108), MARGIN + 222, top - 28, f.regular, 8, GREY);
    if (a.reason) text(page, fit(f.regular, a.reason, 8, 108), MARGIN + 222, top - 40, f.regular, 8, GREY);
    if (!cancelled) {
      drawBarcode(page, a.id, MARGIN + 336, top - 36, 150, 26);
      text(page, a.id, MARGIN + 340, top - 46, f.mono, 8, col);
      page.drawRectangle({ x: right - 20, y: top - 30, width: 16, height: 16, borderColor: NAVY, borderWidth: 1 });
    } else {
      text(page, `${a.id} (abgesagt)`, MARGIN + 340, top - 20, f.mono, 8, col);
    }
    page.drawLine({ start: { x: MARGIN, y: top - rowH + 4 }, end: { x: right, y: top - rowH + 4 }, thickness: 0.4, color: rgb(0.85, 0.87, 0.9) });
    cursor -= rowH;
  }

  const pages = doc.getPages();
  pages.forEach((p) => text(p, `${ctx.business.businessName} · gedruckt am ${formatDateTimeDe(Date.now(), ctx.tz)}`, MARGIN, MARGIN - 6, f.regular, 8, GREY));
  return doc.save();
}

/** Aushang mit persönlichem Buchungs-QR-Code (A4). */
export async function buildBookingPosterPdf(bookingUrl: string, calendarName: string, ctx: PdfContext): Promise<Uint8Array> {
  const { doc, fonts: f, logo } = await setup();
  doc.setTitle(`Buchungs-QR-Code ${calendarName}`);
  const page = doc.addPage(A4);
  const [W, H] = A4;
  const logoW = 260;
  const logoH = drawLogo(page, logo, (W - logoW) / 2, H - MARGIN, logoW);
  let y = H - MARGIN - logoH - 50;
  textCenter(page, "Termin online buchen", W / 2, y, f.bold, 34);
  y -= 26;
  textCenter(page, "QR-Code mit der Handykamera scannen – ohne Konto, in einer Minute.", W / 2, y, f.regular, 12, GREY);
  const qrSize = 340;
  const qrBottom = y - 30 - qrSize;
  page.drawRectangle({ x: (W - qrSize) / 2 - 8, y: qrBottom - 8, width: qrSize + 16, height: qrSize + 16, borderColor: BLUE, borderWidth: 2 });
  drawQr(page, bookingUrl, (W - qrSize) / 2, qrBottom, qrSize);
  textCenter(page, calendarName, W / 2, qrBottom - 34, f.bold, 16);
  const lines = wrapText(f.regular, bookingUrl, 10, W - 2 * MARGIN);
  lines.forEach((l, i) => textCenter(page, l, W / 2, qrBottom - 54 - i * 13, f.regular, 10, GREY));
  const b = ctx.business;
  textCenter(page, [b.businessName, b.address, b.phone && `Tel. ${b.phone}`].filter(Boolean).join(" · "), W / 2, MARGIN, f.regular, 9, GREY);
  return doc.save();
}

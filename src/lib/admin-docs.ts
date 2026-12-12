"use client";
// PDF-/Datei-Erzeugung für den Adminbereich – alles im Browser.
import { collection, getDocs, orderBy, query, where } from "firebase/firestore";
import { appBase, getBusiness } from "./db";
import { fbDb } from "./firebase-client";
import { buildBookingPosterPdf, buildDayOverviewPdf, buildSlipPdf, type PdfContext } from "./pdf";
import { addDays, diffDays, isValidDate, zonedToUtcMs } from "./time";
import type { Appointment, CalendarDoc } from "./types";

const TZ = "Europe/Berlin";

export async function loadCalendars(): Promise<Record<string, CalendarDoc>> {
  const snap = await getDocs(collection(fbDb(), "calendars"));
  return Object.fromEntries(snap.docs.map((d) => [d.id, { ...(d.data() as Omit<CalendarDoc, "id">), id: d.id }]));
}

export async function pdfContext(): Promise<PdfContext> {
  const [business, calendars] = await Promise.all([getBusiness(), loadCalendars()]);
  return { business, appUrl: appBase(), tz: TZ, calendars };
}

export async function appointmentsBetween(fromMs: number, toMs: number): Promise<Appointment[]> {
  const snap = await getDocs(query(collection(fbDb(), "appointments"), where("startMs", ">=", fromMs), where("startMs", "<", toMs), orderBy("startMs")));
  return snap.docs.map((d) => ({ ...(d.data() as Appointment), key: d.id }));
}

export async function dayOverviewPdf(date: string, calendarId?: string): Promise<Uint8Array> {
  if (!isValidDate(date)) throw new Error("Datum ungültig.");
  const ctx = await pdfContext();
  const list = (await appointmentsBetween(zonedToUtcMs(date, "00:00", TZ), zonedToUtcMs(addDays(date, 1), "00:00", TZ))).filter((a) => !calendarId || a.calendarId === calendarId);
  return buildDayOverviewPdf(date, list, ctx);
}

export async function slipsPdf(from: string, to: string, calendarId?: string): Promise<Uint8Array> {
  if (!isValidDate(from) || !isValidDate(to) || to < from) throw new Error("Zeitraum ungültig.");
  if (diffDays(from, to) > 92) throw new Error("Zeitraum zu groß (maximal 92 Tage).");
  const ctx = await pdfContext();
  const list = (await appointmentsBetween(zonedToUtcMs(from, "00:00", TZ), zonedToUtcMs(addDays(to, 1), "00:00", TZ))).filter(
    (a) => a.status !== "abgesagt" && (!calendarId || a.calendarId === calendarId),
  );
  if (list.length === 0) throw new Error("Keine Termine im gewählten Zeitraum.");
  if (list.length > 200) throw new Error("Zu viele Termine für eine PDF (maximal 200).");
  return buildSlipPdf(list, ctx);
}

export async function slipPdf(a: Appointment): Promise<Uint8Array> {
  return buildSlipPdf([a], await pdfContext());
}

export async function posterPdf(cal: CalendarDoc): Promise<Uint8Array> {
  if (!cal.bookable) throw new Error("Dieser Kalender ist nicht öffentlich buchbar.");
  const ctx = await pdfContext();
  return buildBookingPosterPdf(`${appBase()}/buchen/?k=${cal.slug}`, cal.name, ctx);
}

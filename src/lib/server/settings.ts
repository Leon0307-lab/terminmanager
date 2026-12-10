import "server-only";
import { DEFAULT_AVAILABILITY } from "../slots";
import { DEFAULT_TEMPLATES } from "../templates";
import type { AvailabilityConfig, BusinessSettings, CalendarDoc, EmailTemplate, TemplateKey } from "../types";
import { adminDb } from "./firebase-admin";
import { notFound } from "./http";

export const DEFAULT_BUSINESS: BusinessSettings = {
  businessName: "Avdija IT & Digitalservice",
  address: "Am Brinkhof 2, 33813 Oerlinghausen",
  phone: "",
  email: "",
  website: "",
  icsToken: "",
};

export const appUrl = (): string => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");

export async function getBusiness(): Promise<BusinessSettings> {
  const snap = await adminDb().doc("settings/main").get();
  return { ...DEFAULT_BUSINESS, ...(snap.exists ? (snap.data() as Partial<BusinessSettings>) : {}) };
}

export async function getAvailability(calendarId: string): Promise<AvailabilityConfig> {
  const snap = await adminDb().doc(`availability/${calendarId}`).get();
  return { ...DEFAULT_AVAILABILITY, ...(snap.exists ? (snap.data() as Partial<AvailabilityConfig>) : {}) };
}

export async function getCalendar(id: string): Promise<CalendarDoc> {
  const snap = await adminDb().doc(`calendars/${id}`).get();
  if (!snap.exists) throw notFound("Kalender nicht gefunden.");
  return { ...(snap.data() as Omit<CalendarDoc, "id">), id: snap.id };
}

export async function getCalendarBySlug(slug: string): Promise<CalendarDoc> {
  const q = await adminDb().collection("calendars").where("slug", "==", slug).limit(1).get();
  const doc = q.docs[0];
  const cal = doc ? ({ ...(doc.data() as Omit<CalendarDoc, "id">), id: doc.id } as CalendarDoc) : null;
  if (!cal || !cal.bookable) throw notFound("Dieser Buchungslink ist ungültig.");
  return cal;
}

export async function getTemplate(key: TemplateKey): Promise<EmailTemplate> {
  const snap = await adminDb().doc(`emailTemplates/${key}`).get();
  const data = snap.exists ? (snap.data() as Partial<EmailTemplate>) : {};
  return {
    subject: data.subject?.trim() ? data.subject : DEFAULT_TEMPLATES[key].subject,
    body: data.body?.trim() ? data.body : DEFAULT_TEMPLATES[key].body,
  };
}

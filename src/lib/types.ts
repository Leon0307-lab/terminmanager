// Gemeinsame Typen für Server und Client.

export type AppointmentStatus = "gebucht" | "bestaetigt" | "erschienen" | "abgeschlossen" | "abgesagt";

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  gebucht: "Gebucht",
  bestaetigt: "Bestätigt",
  erschienen: "Erschienen",
  abgeschlossen: "Abgeschlossen",
  abgesagt: "Abgesagt",
};

export const STATUS_LIST: AppointmentStatus[] = ["gebucht", "bestaetigt", "erschienen", "abgeschlossen", "abgesagt"];

export type CalendarKind = "beruflich" | "privat";

export interface CalendarDoc {
  id: string;
  name: string;
  kind: CalendarKind;
  color: string; // Hex
  bookable: boolean; // öffentliches Buchungsportal möglich
  slug: string; // persönlicher Buchungs-Code (QR)
  ownerUid: string | null;
  memberUids: string[]; // für spätere Mitarbeiter
  createdAt: number;
}

export interface AppointmentType {
  id: string;
  name: string;
  durationMin: number;
  description: string;
  calendarId: string | null; // null = in allen buchbaren Kalendern
  color: string;
  active: boolean;
  publicBookable: boolean;
}

export interface TimeRange {
  from: string; // HH:mm
  to: string;
}

export type BlockType = "urlaub" | "feiertag" | "sperre";

export interface Block {
  id: string;
  type: BlockType;
  fromDate: string; // YYYY-MM-DD (inklusive)
  toDate: string; // YYYY-MM-DD (inklusive)
  fromTime?: string; // optional: nur Teil des Tages
  toTime?: string;
  reason?: string;
}

export interface AvailabilityConfig {
  timezone: string;
  /** Schlüssel "0".."6" (0 = Sonntag). */
  weekly: Record<string, TimeRange[]>;
  /** Tägliche Pausen (z. B. Mittag), gelten an allen Tagen. */
  breaks: TimeRange[];
  blocks: Block[];
  useHolidays: boolean;
  minLeadMinutes: number;
  maxAdvanceDays: number;
  stepMinutes: number; // Raster der Startzeiten, Vielfaches von 5
  bufferMinutes: number; // Puffer nach jedem Termin, Vielfaches von 5
}

export interface Appointment {
  id: string; // Termin-ID (TM-XXXXXXXX), zugleich Dokument-ID
  calendarId: string;
  typeId: string | null;
  typeName: string;
  title: string; // optional, v. a. für private Einträge
  startMs: number;
  endMs: number; // Terminende
  lockEndMs: number; // Ende inkl. Puffer (für Doppelbuchungsschutz)
  durationMin: number;
  status: AppointmentStatus;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  reason: string; // Anliegen
  notes: string; // interne Notizen
  personId: string | null;
  source: "public" | "admin";
  seriesId: string | null;
  cancelToken: string;
  createdAt: number;
  updatedAt: number;
}

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: number;
}

export type TemplateKey = "confirmation" | "change" | "cancel" | "waitlist";

export interface EmailTemplate {
  subject: string;
  body: string;
}

export interface WaitlistEntry {
  id: string;
  calendarId: string;
  typeId: string | null;
  typeName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  preferredDate: string; // YYYY-MM-DD oder ""
  note: string;
  status: "offen" | "benachrichtigt" | "erledigt";
  createdAt: number;
}

export interface BusinessSettings {
  businessName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  icsToken: string;
}

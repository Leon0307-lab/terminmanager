import { z } from "zod";
import { isValidDate, isValidTime } from "./time";

const clean = (max: number) => z.string().trim().max(max);

export const personFields = {
  firstName: clean(80).min(1, "Vorname fehlt"),
  lastName: clean(80).min(1, "Nachname fehlt"),
  phone: clean(40)
    .min(5, "Telefonnummer fehlt")
    .regex(/^[0-9+()\/\-\s.]+$/, "Telefonnummer enthält ungültige Zeichen"),
  email: clean(200).email("E-Mail-Adresse ist ungültig"),
};

export const publicBookingSchema = z.object({
  k: z.string().trim().min(6).max(40),
  typeId: z.string().trim().min(1).max(60),
  startMs: z.number().int().positive(),
  ...personFields,
  reason: clean(1000).default(""),
  consent: z.literal(true, { errorMap: () => ({ message: "Bitte stimme der Datenverarbeitung zu." }) }),
  website: z.string().max(200).optional(), // Honeypot
});

export const waitlistSchema = z.object({
  k: z.string().trim().min(6).max(40),
  typeId: z.string().trim().min(1).max(60),
  preferredDate: z.string().refine((s) => s === "" || isValidDate(s), "Datum ungültig").default(""),
  ...personFields,
  note: clean(500).default(""),
  consent: z.literal(true, { errorMap: () => ({ message: "Bitte stimme der Datenverarbeitung zu." }) }),
  website: z.string().max(200).optional(),
});

const statusEnum = z.enum(["gebucht", "bestaetigt", "erschienen", "abgeschlossen", "abgesagt"]);

export const adminCreateSchema = z.object({
  calendarId: z.string().min(1),
  typeId: z.string().nullable().default(null),
  typeName: clean(120).default(""),
  title: clean(160).default(""),
  startMs: z.number().int().positive(),
  durationMin: z.number().int().min(5).max(720).refine((n) => n % 5 === 0, "Dauer muss ein Vielfaches von 5 sein"),
  status: statusEnum.default("bestaetigt"),
  firstName: clean(80).default(""),
  lastName: clean(80).default(""),
  phone: clean(40).default(""),
  email: z.union([z.literal(""), clean(200).email("E-Mail-Adresse ist ungültig")]).default(""),
  reason: clean(1000).default(""),
  notes: clean(4000).default(""),
  personId: z.string().nullable().default(null),
  sendMail: z.boolean().default(true),
  repeat: z
    .object({
      every: z.enum(["weekly", "biweekly", "monthly"]),
      count: z.number().int().min(2).max(52),
    })
    .nullable()
    .default(null),
});

export const adminPatchSchema = z
  .object({
    calendarId: z.string().min(1),
    typeId: z.string().nullable(),
    typeName: clean(120),
    title: clean(160),
    startMs: z.number().int().positive(),
    durationMin: z.number().int().min(5).max(720).refine((n) => n % 5 === 0, "Dauer muss ein Vielfaches von 5 sein"),
    status: statusEnum,
    firstName: clean(80),
    lastName: clean(80),
    phone: clean(40),
    email: z.union([z.literal(""), clean(200).email("E-Mail-Adresse ist ungültig")]),
    reason: clean(1000),
    notes: clean(4000),
    sendMail: z.boolean(),
  })
  .partial();

export const timeRangeSchema = z
  .object({ from: z.string().refine(isValidTime), to: z.string().refine(isValidTime) })
  .refine((r) => r.from < r.to, "Ende muss nach Beginn liegen");

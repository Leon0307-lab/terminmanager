"use client";
import { orderBy, where } from "firebase/firestore";
import { useCollection } from "@/lib/hooks";
import type { Appointment, AppointmentType, CalendarDoc, Person, WaitlistEntry } from "@/lib/types";

export const useCalendars = () => useCollection<CalendarDoc>("calendars", () => [orderBy("createdAt")]);
export const useTypes = () => useCollection<AppointmentType>("appointmentTypes");
export const usePersons = () => useCollection<Person>("persons", () => [orderBy("lastName")]);
export const useWaitlist = () => useCollection<WaitlistEntry>("waitlist", () => [orderBy("createdAt", "desc")]);

/** Termine im Zeitraum [fromMs, toMs) in Echtzeit. */
export const useAppointmentsRange = (fromMs: number, toMs: number) =>
  // Dokument-ID = geheimer Schlüssel ("key"); das Feld "id" bleibt die lesbare Termin-ID
  useCollection<Appointment & { id: string }>("appointments", () => [where("startMs", ">=", fromMs), where("startMs", "<", toMs), orderBy("startMs")], [fromMs, toMs], true, "key");

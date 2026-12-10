import type { Appointment, CalendarDoc } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

function icsDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen auf max. 75 Zeichen falten (RFC 5545). */
export function fold(line: string): string {
  const chunks: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    chunks.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  chunks.push(rest);
  return chunks.join("\r\n");
}

export function buildIcs(appointments: Appointment[], calendars: Record<string, CalendarDoc>, name: string, location = ""): string {
  const lines: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Terminmanager//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsEscape(name)}`, "X-WR-TIMEZONE:Europe/Berlin"];
  for (const a of appointments) {
    if (a.status === "abgesagt") continue;
    const who = `${a.firstName} ${a.lastName}`.trim();
    const summary = [a.typeName || a.title || "Termin", who].filter(Boolean).join(" – ");
    const desc = [`Termin-ID: ${a.id}`, a.phone && `Telefon: ${a.phone}`, a.email && `E-Mail: ${a.email}`, a.reason && `Anliegen: ${a.reason}`, a.notes && `Notiz: ${a.notes}`]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${a.id}@terminmanager`,
      `DTSTAMP:${icsDate(a.updatedAt)}`,
      `DTSTART:${icsDate(a.startMs)}`,
      `DTEND:${icsDate(a.endMs)}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      ...(location ? [`LOCATION:${icsEscape(location)}`] : []),
      `CATEGORIES:${icsEscape(calendars[a.calendarId]?.name ?? "Termine")}`,
      `STATUS:${a.status === "gebucht" ? "TENTATIVE" : "CONFIRMED"}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

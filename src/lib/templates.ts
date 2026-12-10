import type { EmailTemplate, TemplateKey } from "./types";

export const TEMPLATE_LABEL: Record<TemplateKey, string> = {
  confirmation: "Terminbestätigung",
  change: "Terminänderung",
  cancel: "Terminabsage",
  waitlist: "Warteliste: Platz frei",
};

export const PLACEHOLDERS: { key: string; label: string }[] = [
  { key: "vorname", label: "Vorname" },
  { key: "nachname", label: "Nachname" },
  { key: "datum", label: "Datum (z. B. Donnerstag, 10.12.2026)" },
  { key: "uhrzeit", label: "Uhrzeit (09:00 – 09:30)" },
  { key: "dauer", label: "Dauer in Minuten" },
  { key: "terminart", label: "Terminart" },
  { key: "termin_id", label: "Termin-ID" },
  { key: "anliegen", label: "Anliegen" },
  { key: "link", label: "Link zum Termin" },
  { key: "buchungslink", label: "Link zur Terminbuchung" },
  { key: "firma", label: "Firmenname" },
  { key: "adresse", label: "Adresse" },
  { key: "telefon", label: "Telefon des Betriebs" },
];

export const DEFAULT_TEMPLATES: Record<TemplateKey, EmailTemplate> = {
  confirmation: {
    subject: "Terminbestätigung {{termin_id}}: {{datum}}, {{uhrzeit}} Uhr",
    body: `Guten Tag {{vorname}} {{nachname}},

vielen Dank für Ihre Terminbuchung. Hiermit bestätigen wir Ihren Termin:

Termin-ID: {{termin_id}}
Terminart: {{terminart}}
Datum: {{datum}}
Uhrzeit: {{uhrzeit}} Uhr
Ort: {{adresse}}

Ihre Terminbestätigung mit QR-Code und Barcode finden Sie im Anhang (PDF). Bitte bringen Sie diese ausgedruckt oder digital zum Termin mit.

Termin ansehen oder absagen: {{link}}

Freundliche Grüße
{{firma}}
{{telefon}}`,
  },
  change: {
    subject: "Terminänderung {{termin_id}}: neu {{datum}}, {{uhrzeit}} Uhr",
    body: `Guten Tag {{vorname}} {{nachname}},

Ihr Termin wurde geändert. Die aktuellen Daten:

Termin-ID: {{termin_id}}
Terminart: {{terminart}}
Datum: {{datum}}
Uhrzeit: {{uhrzeit}} Uhr
Ort: {{adresse}}

Die aktualisierte Terminbestätigung finden Sie im Anhang. Der bisherige Zettel ist nicht mehr gültig.

Termin ansehen oder absagen: {{link}}

Freundliche Grüße
{{firma}}
{{telefon}}`,
  },
  cancel: {
    subject: "Terminabsage {{termin_id}}",
    body: `Guten Tag {{vorname}} {{nachname}},

Ihr Termin am {{datum}} um {{uhrzeit}} Uhr (Termin-ID {{termin_id}}) wurde abgesagt.

Einen neuen Termin können Sie jederzeit hier buchen: {{buchungslink}}

Freundliche Grüße
{{firma}}
{{telefon}}`,
  },
  waitlist: {
    subject: "Es ist ein Termin frei geworden",
    body: `Guten Tag {{vorname}} {{nachname}},

Sie stehen bei uns auf der Warteliste für „{{terminart}}“. Es sind jetzt Termine verfügbar. Buchen Sie direkt hier:

{{buchungslink}}

Freundliche Grüße
{{firma}}
{{telefon}}`,
  },
};

export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

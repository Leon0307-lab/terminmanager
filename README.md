# Terminmanager

Digitaler Terminmanager für Avdija IT & Digitalservice: öffentliches Buchungsportal per QR-Code, Adminbereich mit Kalender,
Terminzettel als A4-PDF (mit **QR-Code und Code-128-Barcode der Termin-ID**), E-Mails über Resend.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Firebase (Firestore, Auth) · Resend · Vercel

## Wichtig: Status

Der Code wurde ohne `npm install` geschrieben (kein Paketzugriff in der Entwicklungsumgebung). Getestet sind die Kernmodule (siehe unten).
Der erste `npm install && npm run build` bei dir ist der erste echte Gesamtlauf – melde Fehlermeldungen, dann wird nachgebessert.

## Einrichtung

### 1. Lokal starten
```bash
npm install
cp .env.example .env.local   # Werte eintragen (siehe unten)
npm test                      # Kernlogik-Tests
npm run dev
```

### 2. Firebase
1. [console.firebase.google.com](https://console.firebase.google.com) → Projekt anlegen.
2. **Firestore** anlegen, Standort in der EU (z. B. `eur3` oder `europe-west3` Frankfurt).
3. **Authentication** → Anmeldemethode „E-Mail/Passwort“ aktivieren → unter „Users“ dein Konto anlegen.
4. **Storage wird nicht benötigt** (kein Bezahlplan nötig). Backups liegen in Firestore.
5. Projekteinstellungen → „Meine Apps“ → Web-App registrieren → die `NEXT_PUBLIC_FIREBASE_*`-Werte übernehmen.
6. Projekteinstellungen → Dienstkonten → „Neuen privaten Schlüssel generieren“ → `project_id`, `client_email`, `private_key` in
   `FIREBASE_ADMIN_*` eintragen. **Die JSON-Datei niemals ins Repository legen.**
7. Regeln und Indizes veröffentlichen: `npm i -g firebase-tools && firebase login && firebase deploy --only firestore`
   (Projekt vorher mit `firebase use <projekt-id>` wählen).
8. Admin freischalten (einmalig, danach ab- und anmelden):
   `node --env-file=.env.local scripts/set-admin.mjs deine@mail.de`

Beim ersten Login legt die App automatisch zwei Kalender (Beruflich, Privat), drei Beispiel-Terminarten und Standard-Öffnungszeiten an.

### 3. Resend (E-Mail)
1. [resend.com](https://resend.com) → Domain hinzufügen und die DNS-Einträge (SPF/DKIM) setzen, bis sie „verified“ ist.
2. API-Key erzeugen → `RESEND_API_KEY`; `MAIL_FROM` z. B. `"Avdija IT & Digitalservice <termine@deine-domain.de>"`.
Ohne diese Werte läuft die App weiter, E-Mails werden dann übersprungen (Terminzettel bleibt per Download verfügbar).

### 4. GitHub + Vercel
1. Repository pushen (dieses Repo).
2. [vercel.com](https://vercel.com) → „Add New Project“ → GitHub-Repo importieren. Jeder Push auf `main` deployt automatisch.
3. Alle Variablen aus `.env.example` unter *Settings → Environment Variables* eintragen (`APP_URL` = deine Vercel-/Eigene-Domain).
4. Region der Funktionen auf Frankfurt (`fra1`) stellen (Settings → Functions) für EU-Verarbeitung.
5. `CRON_SECRET` setzen – Vercel ruft damit täglich `/api/cron/backup` auf (siehe `vercel.json`).

### 5. Vor dem Livegang
- **Impressum** und **Datenschutzerklärung** ausfüllen (`src/app/impressum`, `src/app/datenschutz`) – bewusst ohne Mustertext.
- Auftragsverarbeitungsverträge mit Google (Firebase), Vercel und Resend abschließen.
- Einstellungen → Betrieb: Telefon, E-Mail ergänzen; Verfügbarkeit prüfen; Aushang mit QR-Code drucken.

## Funktionsüberblick

| Bereich | Umsetzung |
|---|---|
| Buchungsportal `/buchen?k=<Code>` | ohne Konto, Terminart, nur freie Zeiten, Pflichtfelder, Einwilligung, Honeypot, Rate-Limit |
| Doppelbuchungsschutz | Firestore-Transaktion über 5-Minuten-Sperren (`slotLocks`), siehe `src/lib/server/booking.ts` |
| Termin-ID | `TM-XXXXXXXX`, zufällig, ohne verwechselbare Zeichen (31⁸ Möglichkeiten) |
| Terminzettel (PDF, A4) | QR-Code (Link zum Termin) + Code-128-Barcode der Termin-ID, Logo, alle Angaben |
| QR-Code-Inhalt | `…/termin/<ID>?t=<geheimer Token>` → Termin ansehen/absagen; Token schützt vor Erraten |
| E-Mails | Bestätigung (mit PDF), Änderung, Absage, Warteliste; Vorlagen mit Platzhaltern editierbar |
| Admin | Dashboard, Kalender Tag/Woche/Monat mit Drag-and-drop, Termine/Suche/Filter, Personen, Warteliste, Statistik |
| Verfügbarkeit | Wochentage/Zeiten, Pausen, Urlaub, Sperrzeiten, Feiertage NRW, Vorlauf, Vorausbuchung, Puffer, Terminarten |
| Erweiterungen | Tagesübersicht (PDF mit Barcodes), Serientermine, Warteliste, ICS-Abo, Sammel-PDF aller Terminzettel, Backups (Firestore + JSON-Download), Änderungsprotokoll |

## Tests
`npm test` prüft u. a.: Code 128 gegen eine unabhängige Implementierung, Zeitzonen und Sommerzeit, Feiertage, Slot-Berechnung
(Puffer, Pausen, Urlaub, Vorlauf), Termin-IDs, Terminserien, PDF-Erzeugung (A4, Seitenumbruch, Sonderzeichen).
**Nicht automatisiert getestet** (braucht echte Dienste): Firestore-Transaktionen, E-Mail-Versand, Login. Manuelle Prüfliste:

1. Zwei Browser-Tabs: denselben Slot gleichzeitig buchen → genau einer gewinnt, der andere bekommt „bereits belegt“.
2. Buchung durchführen → E-Mail mit PDF kommt an; QR-Code des Zettels mit dem Handy scannen → Terminseite öffnet sich.
3. Barcode mit Scanner/App lesen → liefert die Termin-ID.
4. Termin im Kalender per Drag-and-drop verschieben → Änderungs-E-Mail; Termin absagen → Slot wird wieder frei.
5. Urlaub eintragen → Tage erscheinen im Portal nicht mehr buchbar.

## Später: Mitarbeiter
Datenmodell ist vorbereitet: jeder Kalender hat `ownerUid`/`memberUids`, eigene Verfügbarkeit und Terminarten sind kalenderbezogen.
Ergänzen: Rollen-Claim (z. B. `role: "staff"`), Regeln/`requireAdmin` auf Kalender-Mitgliedschaft einschränken, Einladung per Auth.

## Sicherheit
- Keine Schlüssel im Code; `.env*` ist in `.gitignore`.
- Firestore: Clients dürfen nur als Admin lesen/schreiben; Termine und Sperren schreibt ausschließlich der Server.
- Öffentliche Termin-Links sind nur mit geheimem Token zugänglich; Fehlermeldungen verraten nicht, ob eine ID existiert.

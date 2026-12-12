# Terminmanager – Avdija IT & Digitalservice

Terminverwaltung mit Kunden-Buchungsportal (per QR-Code), Terminzetteln (PDF mit QR + Barcode), Check-in per Scan und Aufrufanzeige.
**Kosten: 0 €** – nur GitHub Pages (Hosting) und Firebase Spark (Firestore + Login). Kein Vercel, kein Server, keine E-Mails.

## Seiten
| Adresse | Zweck |
|---|---|
| `/buchen/?k=<code>` | Kunden-Buchung (QR-Code je Kalender, Aushang als PDF in Einstellungen) |
| `/termin/?k=<schlüssel>` | Terminstatus, Terminzettel, Absage (QR-Code auf dem Zettel) |
| `/admin/` | Dashboard, Kalender, Termine, Personen, Warteliste, Verfügbarkeit, Statistik, Einstellungen |
| `/admin/scan/` | Barcode/QR scannen → „Erschienen“, „Fertig“, Aufrufen |
| `/admin/aufruf/` | Heutige Termine aufrufen (Signalton auf der Anzeige) |
| `/anzeige/` | Bildschirm im Wartebereich (zeigt nur Termin-ID + Schalter) |

## Einrichtung (einmalig)
1. **Firebase** → Firestore Database anlegen (Region `eur3`/EU, Produktionsmodus). Storage wird *nicht* gebraucht.
2. **Authentication** → Sign-in method → *Google* aktivieren (optional E-Mail/Passwort). Unter *Settings → Authorized domains* `leon0307-lab.github.io` hinzufügen.
3. **Regeln**: Inhalt von `firestore.rules` in Firestore → Regeln einfügen → *Veröffentlichen*. Die Admin-E-Mail steht oben in der Datei (`isAdmin()`); weitere Admins dort eintragen.
4. **GitHub** → Settings → Pages → Source: *GitHub Actions*. Jeder Push auf `main` baut und veröffentlicht automatisch unter `https://leon0307-lab.github.io/terminmanager/`.
   *Achtung:* GitHub Pages ist im kostenlosen Tarif nur für **öffentliche** Repos verfügbar. Alternative bei privatem Repo: Firebase Hosting (ebenfalls kostenlos).
5. Impressum/Datenschutz (`src/app/impressum`, `src/app/datenschutz`) mit echten Angaben füllen.
6. Erstes Login als Admin: Kalender, Terminarten und Einstellungen werden automatisch angelegt.

Die Firebase-Web-Konfiguration in `src/lib/firebase-client.ts` ist öffentlich (kein Geheimnis); abgesichert wird alles über die Firestore-Regeln. Per `NEXT_PUBLIC_FIREBASE_*`-Variablen überschreibbar. **Service-Account-Schlüssel werden nicht benötigt und gehören nie ins Repo.**

## Wie es funktioniert (ohne Server)
- Alles läuft im Browser gegen Firestore; **die Sicherheitsregeln ersetzen die Server-Logik**.
- Termin-ID `TM-XXXXXXXX` (Anzeige/Barcode). Das Dokument selbst hat einen geheimen 32-stelligen Schlüssel, der nur im QR-Link steckt.
- **Doppelbuchungsschutz:** je Kalender und 15 Minuten ein Sperr-Dokument. Die Regeln lassen einen öffentlichen Termin nur zu, wenn alle seine Abschnitte in derselben Transaktion *neu* gesperrt werden.
- PDFs, QR, Code128, ICS und Backup entstehen im Browser.

## Ehrliche Grenzen
- **Kein Spam-/Rate-Limit** (nur Honeypot). Bots könnten Termine oder Sperren anlegen; „Aufräumen“ in den Einstellungen entfernt verwaiste Sperren. Später: Firebase App Check.
- **Öffnungszeiten** werden nur in der Oberfläche geprüft; die Regeln verhindern nur Überschneidungen, ungültige Daten und falsche Terminarten.
- Online buchbare Termine: 15–60 Minuten, in 15er-Schritten. Kein Puffer.
- Vom Kunden abgesagte Termine geben ihr Zeitfenster erst frei, wenn der Adminbereich geöffnet wird.
- Gründe von Sperren/Urlaub sind öffentlich lesbar (Verfügbarkeit ist öffentlich). Neutral formulieren.
- Keine E-Mails, kein automatisches Backup, kein ICS-Abo: Backup und ICS-Export als Download in den Einstellungen (regelmäßig sichern!).
- Die Regeln konnten ohne Emulator nicht automatisch getestet werden. Nach dem Veröffentlichen: Testbuchung, zweite Buchung desselben Slots (muss scheitern), Absage.

## Entwicklung
`npm install`, `npm test` (Zeit, Slots, Code128, PDF, ICS …), `npm run dev`, `npm run build` (statischer Export nach `out/`).
Für Unterordner-Hosting: `NEXT_PUBLIC_BASE_PATH=/terminmanager`.

import Link from "next/link";

export const metadata = { title: "Datenschutz" };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-6 text-lg font-semibold">{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{children}</p>;

export default function Datenschutz() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link href="/" className="text-sm text-brand-600 hover:underline">← Zurück</Link>
      <h1 className="mt-4 text-2xl font-bold">Datenschutzerklärung</h1>

      <H>1. Verantwortlicher</H>
      <P>
        Leon Avdija, Am Brinkhof 2, 33813 Oerlinghausen, E-Mail: avdijaleon06@gmail.com, Telefon: 0172 7853555.
      </P>

      <H>2. Welche Daten ich verarbeite und warum</H>
      <P>
        <strong>Terminbuchung.</strong> Wenn Sie einen Termin buchen, speichere ich Vorname, Nachname, Telefonnummer, E-Mail-Adresse,
        Ihr Anliegen (freiwillige Angabe), die gewählte Terminart sowie Datum und Uhrzeit. Dazu erzeuge ich eine Termin-ID
        (z. B. TM-XXXXXXXX) und einen geheimen Link, der im QR-Code auf Ihrem Terminzettel steckt. Zweck ist die Vergabe,
        Durchführung und Verwaltung Ihres Termins; ich kann Sie so bei Rückfragen oder Änderungen erreichen. Rechtsgrundlage ist
        Art. 6 Abs. 1 lit. b DSGVO (Vertrag bzw. vorvertragliche Maßnahmen) und, soweit Sie freiwillige Angaben machen,
        Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, die Sie vor der Buchung per Häkchen erteilen).
      </P>
      <P>
        <strong>Warteliste.</strong> Tragen Sie sich in die Warteliste ein, speichere ich dieselben Angaben, um Sie anzurufen oder
        anzuschreiben, wenn ein Termin frei wird.
      </P>
      <P>
        <strong>Check-in und Aufruf.</strong> Beim Termin kann der Barcode oder QR-Code Ihres Terminzettels gescannt werden, um Ihr
        Erscheinen zu vermerken. Auf der Aufrufanzeige im Wartebereich erscheinen ausschließlich Ihre Termin-ID und der Schalter,
        keine Namen.
      </P>
      <P>
        <strong>Terminstatus und Absage.</strong> Über den Link bzw. QR-Code auf Ihrem Terminzettel können Sie Ihren Termin
        ansehen und absagen. Wer diesen Link kennt, kann Ihren Termin einsehen. Bitte geben Sie ihn nicht weiter.
      </P>
      <P>
        <strong>Technische Daten.</strong> Beim Aufruf der Seite verarbeiten die Hosting- und Datenbankdienste technisch notwendige
        Verbindungsdaten (z. B. IP-Adresse, Zeitpunkt), um die Seite auszuliefern und missbräuchliche Zugriffe zu verhindern
        (Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse am sicheren Betrieb).
      </P>

      <H>3. Empfänger / eingesetzte Dienstleister</H>
      <P>
        <strong>GitHub Pages</strong> (GitHub Inc., Microsoft, USA) liefert die Webseite aus. GitHub kann dabei Ihre IP-Adresse
        verarbeiten. Die Übermittlung in die USA stützt sich auf den Angemessenheitsbeschluss zum EU-US Data Privacy Framework
        bzw. Standardvertragsklauseln.
      </P>
      <P>
        <strong>Google Firebase / Cloud Firestore</strong> (Google Ireland Limited bzw. Google LLC) speichert die Termin- und
        Wartelistendaten und dient der Anmeldung im Verwaltungsbereich. Die Datenbank wurde in einer EU-Region eingerichtet.
        Eine Übermittlung in Drittländer kann bei Supportfällen nicht völlig ausgeschlossen werden und stützt sich dann auf
        Standardvertragsklauseln bzw. das EU-US Data Privacy Framework.
      </P>
      <P>Es werden keine E-Mails über diese Seite versendet, kein Tracking, keine Werbung und keine Analyse-Dienste eingesetzt.</P>

      <H>4. Cookies und lokale Speicherung</H>
      <P>
        Diese Seite setzt keine Tracking-Cookies. Im Browser wird lediglich Ihre Wahl für Hell-/Dunkelmodus gespeichert; im
        Verwaltungsbereich außerdem Bedieneinstellungen. Diese Daten verlassen Ihr Gerät nicht. Die Anmeldung im Verwaltungsbereich
        (nur für mich) nutzt Firebase Authentication.
      </P>

      <H>5. Speicherdauer</H>
      <P>
        Termindaten speichere ich bis zu 12 Monate nach dem Termin und lösche sie danach, sofern keine gesetzlichen
        Aufbewahrungspflichten entgegenstehen. Wartelisteneinträge lösche ich, sobald sie erledigt sind, spätestens nach
        3 Monaten. Auf Wunsch lösche ich Ihre Daten früher.
      </P>

      <H>6. Ihre Rechte</H>
      <P>
        Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung
        (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Eine erteilte Einwilligung können Sie jederzeit mit
        Wirkung für die Zukunft widerrufen. Wenden Sie sich dazu an die oben genannte Adresse oder E-Mail. Außerdem können Sie sich
        bei einer Datenschutzaufsichtsbehörde beschweren, z. B. der Landesbeauftragten für Datenschutz und Informationsfreiheit
        Nordrhein-Westfalen (www.ldi.nrw.de).
      </P>

      <H>7. Pflicht zur Angabe</H>
      <P>
        Name, Telefonnummer und E-Mail-Adresse sind für die Terminvergabe erforderlich. Ohne diese Angaben ist keine Buchung möglich.
        Das Anliegen ist freiwillig.
      </P>

      <H>8. Datensicherheit</H>
      <P>
        Die Übertragung erfolgt verschlüsselt (HTTPS). Der Zugriff auf die Termindaten ist über Zugriffsregeln der Datenbank
        beschränkt; den Verwaltungsbereich kann nur ich nach Anmeldung nutzen.
      </P>

      <p className="mt-8 text-xs text-slate-500">Stand: Dezember 2026</p>
    </main>
  );
}

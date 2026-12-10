import Link from "next/link";

export const metadata = { title: "Datenschutz" };

export default function Datenschutz() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link href="/" className="text-sm text-brand-600 hover:underline">← Zurück</Link>
      <h1 className="mt-4 text-2xl font-bold">Datenschutzerklärung</h1>
      <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Vor dem Produktivbetrieb ausfüllen:</strong> Hier gehört Ihre Datenschutzerklärung hin. Nennen Sie darin den Verantwortlichen
        und die Zwecke und Rechtsgrundlagen der Verarbeitung (Terminbuchung: Name, Telefon, E-Mail, Anliegen; Speicherdauer; Rechte der
        Betroffenen) sowie die eingesetzten Dienstleister: Google Firebase (Datenbank, Anmeldung; EU-Region wählen und
        Auftragsverarbeitungsvertrag abschließen), Vercel (Hosting), Resend (E-Mail-Versand). Lassen Sie den Text prüfen, z. B. mit
        einem Datenschutz-Generator oder durch eine Fachperson. Datei: <code>src/app/datenschutz/page.tsx</code>.
      </p>
    </main>
  );
}

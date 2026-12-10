import Link from "next/link";

export const metadata = { title: "Impressum" };

export default function Impressum() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link href="/" className="text-sm text-brand-600 hover:underline">← Zurück</Link>
      <h1 className="mt-4 text-2xl font-bold">Impressum</h1>
      <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Vor dem Produktivbetrieb ausfüllen:</strong> Diese Seite enthält bewusst keinen Mustertext. Tragen Sie hier Ihre
        gesetzlich vorgeschriebenen Anbieterangaben (§ 5 DDG: Name, ladungsfähige Anschrift, Kontakt per E-Mail und Telefon, ggf.
        Umsatzsteuer-ID) ein. Datei: <code>src/app/impressum/page.tsx</code>.
      </p>
    </main>
  );
}

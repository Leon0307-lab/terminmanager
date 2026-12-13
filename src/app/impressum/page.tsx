import Link from "next/link";

export const metadata = { title: "Impressum" };

export default function Impressum() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link href="/" className="text-sm text-brand-600 hover:underline">← Zurück</Link>
      <h1 className="mt-4 text-2xl font-bold">Impressum</h1>

      <h2 className="mt-6 text-lg font-semibold">Anbieter</h2>
      <p className="mt-2">
        Leon Avdija<br />
        Am Brinkhof 2<br />
        33813 Oerlinghausen<br />
        Deutschland
      </p>

      <h2 className="mt-6 text-lg font-semibold">Kontakt</h2>
      <p className="mt-2">
        Telefon: <a className="text-brand-600 hover:underline" href="tel:+491727853555">0172 7853555</a><br />
        E-Mail: <a className="text-brand-600 hover:underline" href="mailto:avdijaleon06@gmail.com">avdijaleon06@gmail.com</a>
      </p>

      <h2 className="mt-6 text-lg font-semibold">Hinweis</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Diese Terminverwaltung wird privat betrieben und dient der Vergabe von Terminen. Sie ist kein Online-Shop; es werden keine
        Waren oder Zahlungen über diese Seite abgewickelt.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Haftung für Inhalte und Links</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Die Inhalte dieser Seite werden mit Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit und Aktualität übernehme ich
        jedoch keine Gewähr. Verlinkte externe Seiten habe ich bei der Verlinkung geprüft; auf spätere Änderungen habe ich keinen
        Einfluss. Bei Bekanntwerden von Rechtsverletzungen entferne ich solche Links umgehend.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Urheberrecht</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Texte, Gestaltung und Logo dieser Seite unterliegen dem Urheberrecht. Eine Vervielfältigung oder Verwendung ist nur mit
        meiner Zustimmung erlaubt.
      </p>

      <p className="mt-8 text-xs text-slate-500">Stand: Dezember 2026</p>
    </main>
  );
}

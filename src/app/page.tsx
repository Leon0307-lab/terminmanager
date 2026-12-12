import Link from "next/link";
import { asset } from "@/lib/util";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset("/logo.png")} alt="Avdija IT & Digitalservice" className="w-72 max-w-full dark:rounded-2xl dark:bg-white dark:p-2" />
      <h1 className="text-3xl font-bold tracking-tight">Terminmanager</h1>
      <p className="text-slate-600 dark:text-slate-300">
        Einen Termin buchen Sie bequem über den persönlichen QR-Code oder den Buchungslink, den Sie von uns erhalten haben.
      </p>
      <Link href="/admin/" className="btn-secondary">Zum Adminbereich</Link>
      <nav className="flex gap-4 text-xs text-slate-500">
        <Link href="/impressum/" className="hover:underline">Impressum</Link>
        <Link href="/datenschutz/" className="hover:underline">Datenschutz</Link>
      </nav>
    </main>
  );
}

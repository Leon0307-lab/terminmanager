"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Spinner, cx } from "@/components/ui";
import { adminApi, errMsg } from "@/lib/api-client";
import { fbAuth } from "@/lib/firebase-client";
import { useAuthState } from "@/lib/hooks";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "🏠" },
  { href: "/admin/kalender", label: "Kalender", icon: "📅" },
  { href: "/admin/termine", label: "Termine", icon: "🗂️" },
  { href: "/admin/personen", label: "Personen", icon: "👥" },
  { href: "/admin/warteliste", label: "Warteliste", icon: "⏳" },
  { href: "/admin/verfuegbarkeit", label: "Verfügbarkeit", icon: "🕒" },
  { href: "/admin/vorlagen", label: "E-Mail-Vorlagen", icon: "✉️" },
  { href: "/admin/statistik", label: "Statistik", icon: "📊" },
  { href: "/admin/einstellungen", label: "Einstellungen", icon: "⚙️" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const auth = useAuthState();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  // Erststart: Kalender, Terminarten und Einstellungen anlegen (nur wenn leer)
  useEffect(() => {
    if (auth.isAdmin) adminApi("/api/admin/seed", { method: "POST" }).catch(() => undefined);
  }, [auth.isAdmin]);

  if (auth.loading) return <Spinner />;
  if (!auth.user) return <Login />;
  if (!auth.isAdmin) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Das Konto <strong>{auth.user.email}</strong> hat keine Administratorrechte. Führen Sie einmalig
          <code className="mx-1 rounded bg-white px-1">npm run set-admin -- {auth.user.email}</code> aus und melden Sie sich neu an.
        </p>
        <button className="btn-secondary mt-4" onClick={() => signOut(fbAuth())}>Abmelden</button>
      </main>
    );
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside className={cx("fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-200 bg-white p-4 transition dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Logo" className="mb-4 h-14 w-auto rounded bg-white" />
        <nav className="space-y-1">
          {NAV.map((n) => {
            const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium", active ? "bg-brand-600 text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800")}>
                <span aria-hidden>{n.icon}</span>{n.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <button className="btn-ghost lg:hidden" onClick={() => setOpen(true)} aria-label="Menü">☰</button>
          <span className="hidden text-sm text-slate-500 lg:block">Terminmanager</span>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 sm:inline">{auth.user.email}</span>
            <ThemeToggle />
            <button className="btn-secondary" onClick={() => signOut(fbAuth())}>Abmelden</button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await signInWithEmailAndPassword(fbAuth(), email, pw);
    } catch (e2) {
      const code = (e2 as { code?: string }).code ?? "";
      setErr(code.includes("too-many") ? "Zu viele Versuche. Bitte später erneut versuchen." : code.startsWith("auth/") ? "E-Mail oder Passwort ist falsch." : errMsg(e2));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <form onSubmit={submit} className="card space-y-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Logo" className="mx-auto h-20 w-auto rounded bg-white" />
        <h1 className="text-center text-xl font-bold">Anmeldung</h1>
        <input className="input" type="email" required placeholder="E-Mail" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" type="password" required placeholder="Passwort" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {err && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Anmelden …" : "Anmelden"}</button>
      </form>
    </main>
  );
}

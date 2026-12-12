"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { BarcodeSvg, QrImage } from "@/components/Codes";
import { Spinner, StatusBadge } from "@/components/ui";
import { appBase, cancelByCustomer, getAppointmentByKey, getBusiness } from "@/lib/db";
import { fbDb } from "@/lib/firebase-client";
import { buildSlipPdf } from "@/lib/pdf";
import { formatDateLongDe, utcMsToZoned } from "@/lib/time";
import type { Appointment, BusinessSettings, CalendarDoc } from "@/lib/types";
import { asset, errMsg, openPdf } from "@/lib/util";

interface Info {
  appointment: Appointment;
  calendar: CalendarDoc | null;
  business: BusinessSettings;
}

export function TerminStatus() {
  const key = useSearchParams().get("k") ?? "";
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!key) {
      setError("Dieser Link ist unvollständig. Bitte den QR-Code auf dem Terminzettel erneut scannen.");
      return;
    }
    (async () => {
      const appointment = await getAppointmentByKey(key);
      if (!appointment) throw new Error("Termin nicht gefunden.");
      const business = await getBusiness();
      let calendar: CalendarDoc | null = null;
      try {
        const c = await getDoc(doc(fbDb(), "calendars", appointment.calendarId));
        if (c.exists()) calendar = { ...(c.data() as Omit<CalendarDoc, "id">), id: c.id };
      } catch {
        calendar = null; // nicht buchbare (private) Kalender sind nicht öffentlich lesbar
      }
      setInfo({ appointment, calendar, business });
    })().catch((e) => setError(errMsg(e)));
  }, [key]);

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      await cancelByCustomer(key);
      setInfo((i) => (i ? { ...i, appointment: { ...i.appointment, status: "abgesagt" } } : i));
      setConfirming(false);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function pdf() {
    if (!info) return;
    try {
      await openPdf(
        () => buildSlipPdf([info.appointment], { business: info.business, appUrl: appBase(), tz: "Europe/Berlin", calendars: info.calendar ? { [info.calendar.id]: info.calendar } : {} }),
        `Terminzettel-${info.appointment.id}.pdf`,
      );
    } catch (e) {
      setError(errMsg(e));
    }
  }

  if (error && !info) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>
        <p className="mt-4 text-xs text-slate-500">Bitte öffnen Sie den Link aus Ihrer Bestätigung oder scannen Sie den QR-Code auf dem Terminzettel erneut.</p>
      </main>
    );
  }
  if (!info) return <Spinner />;

  const a = info.appointment;
  const s = utcMsToZoned(a.startMs);
  const e = utcMsToZoned(a.endMs);
  const link = `${appBase()}/termin/?k=${encodeURIComponent(a.key)}`;
  const canCancel = (a.status === "gebucht" || a.status === "bestaetigt") && a.startMs > Date.now();
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <div className="card text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset("/logo.png")} alt={info.business.businessName} className="mx-auto h-16 w-auto rounded-lg bg-white" />
        <h1 className="mt-4 text-2xl font-bold">Ihr Termin</h1>
        <div className="mt-2"><StatusBadge status={a.status} /></div>
        <p className="mt-4 text-lg font-semibold">{formatDateLongDe(s.date)}</p>
        <p className="text-slate-600 dark:text-slate-300">{s.time} – {e.time} Uhr · {a.durationMin} Min.</p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{a.typeName}</p>
        <p className="mt-1 text-sm text-slate-500">{info.business.businessName} · {info.business.address}</p>
        <div className="mx-auto mt-5 max-w-xs rounded-xl border-2 border-brand-600 bg-brand-50 p-3 dark:bg-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Termin-ID</p>
          <p className="font-mono text-2xl font-bold tracking-wider">{a.id}</p>
        </div>
        {a.status !== "abgesagt" && (
          <div className="mt-4 flex flex-col items-center gap-3">
            <QrImage value={link} size={150} className="rounded-lg border border-slate-200" />
            <div className="w-full max-w-[260px]"><BarcodeSvg value={a.id} height={60} className="rounded border border-slate-200" /></div>
          </div>
        )}
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          {a.status !== "abgesagt" && (
            <button className="btn-secondary" onClick={pdf}>Terminzettel (PDF)</button>
          )}
          {canCancel && !confirming && <button className="btn-secondary text-red-700" onClick={() => setConfirming(true)}>Termin absagen</button>}
          {a.status === "abgesagt" && info.calendar?.bookable && <Link className="btn-primary" href={`/buchen/?k=${info.calendar.slug}`}>Neuen Termin buchen</Link>}
        </div>
        {confirming && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-medium">Möchten Sie diesen Termin wirklich absagen?</p>
            <div className="mt-3 flex justify-center gap-2">
              <button className="btn-danger" disabled={busy} onClick={cancel}>{busy ? "Wird abgesagt …" : "Ja, absagen"}</button>
              <button className="btn-secondary" onClick={() => setConfirming(false)}>Nein</button>
            </div>
          </div>
        )}
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {info.business.phone && <p className="mt-5 text-xs text-slate-500">Fragen? Tel. {info.business.phone}</p>}
        <p className="mt-4 text-xs"><Link className="text-slate-400 hover:underline" href={`/admin/termine/?q=${a.id}`}>Mitarbeiter: im Adminbereich öffnen</Link></p>
      </div>
    </main>
  );
}

"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BarcodeSvg, QrImage } from "@/components/Codes";
import { Spinner, StatusBadge } from "@/components/ui";
import { errMsg, publicApi } from "@/lib/api-client";
import type { AppointmentStatus } from "@/lib/types";
import { formatDateLongDe, utcMsToZoned } from "@/lib/time";

interface Info {
  id: string;
  status: AppointmentStatus;
  startMs: number;
  endMs: number;
  durationMin: number;
  typeName: string;
  firstName: string;
  calendarName: string;
  bookingSlug: string | null;
  business: { name: string; address: string; phone: string };
  canCancel: boolean;
}

export function TerminStatus() {
  const { id } = useParams<{ id: string }>();
  const t = useSearchParams().get("t") ?? "";
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const q = `?t=${encodeURIComponent(t)}`;

  useEffect(() => {
    publicApi<Info>(`/api/public/appointments/${id}${q}`).then(setInfo, (e) => setError(errMsg(e)));
  }, [id, q]);

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      await publicApi(`/api/public/appointments/${id}${q}`, { method: "DELETE" });
      setInfo((i) => (i ? { ...i, status: "abgesagt", canCancel: false } : i));
      setConfirming(false);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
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

  const s = utcMsToZoned(info.startMs);
  const e = utcMsToZoned(info.endMs);
  const link = `${location.origin}/termin/${info.id}${q}`;
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <div className="card text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt={info.business.name} className="mx-auto h-16 w-auto rounded-lg bg-white" />
        <h1 className="mt-4 text-2xl font-bold">Ihr Termin</h1>
        <div className="mt-2"><StatusBadge status={info.status} /></div>
        <p className="mt-4 text-lg font-semibold">{formatDateLongDe(s.date)}</p>
        <p className="text-slate-600 dark:text-slate-300">{s.time} – {e.time} Uhr · {info.durationMin} Min.</p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{info.typeName}</p>
        <p className="mt-1 text-sm text-slate-500">{info.business.name} · {info.business.address}</p>
        <div className="mx-auto mt-5 max-w-xs rounded-xl border-2 border-brand-600 bg-brand-50 p-3 dark:bg-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Termin-ID</p>
          <p className="font-mono text-2xl font-bold tracking-wider">{info.id}</p>
        </div>
        {info.status !== "abgesagt" && (
          <div className="mt-4 flex flex-col items-center gap-3">
            <QrImage value={link} size={150} className="rounded-lg border border-slate-200" />
            <div className="w-full max-w-[260px]"><BarcodeSvg value={info.id} height={60} className="rounded border border-slate-200" /></div>
          </div>
        )}
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          {info.status !== "abgesagt" && (
            <a className="btn-secondary" href={`/api/public/appointments/${info.id}/pdf${q}`} target="_blank" rel="noopener noreferrer">Terminzettel (PDF)</a>
          )}
          {info.canCancel && !confirming && <button className="btn-secondary text-red-700" onClick={() => setConfirming(true)}>Termin absagen</button>}
          {info.status === "abgesagt" && info.bookingSlug && <Link className="btn-primary" href={`/buchen?k=${info.bookingSlug}`}>Neuen Termin buchen</Link>}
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
        <p className="mt-4 text-xs"><Link className="text-slate-400 hover:underline" href={`/admin/termine?id=${info.id}`}>Mitarbeiter: im Adminbereich öffnen</Link></p>
      </div>
    </main>
  );
}

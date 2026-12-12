"use client";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import { useCalendars, useWaitlist } from "@/components/data";
import { Empty, PageTitle, Spinner, useToast } from "@/components/ui";
import { fbDb } from "@/lib/firebase-client";
import { formatDateDe, formatDateTimeDe } from "@/lib/time";

export default function WartelistePage() {
  useToast();
  const wait = useWaitlist();
  const cals = useCalendars();
  const calName = (id: string) => cals.data.find((c) => c.id === id)?.name ?? "";
  if (wait.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Warteliste" />
      {wait.data.length === 0 ? <Empty>Die Warteliste ist leer. Einträge entstehen, wenn Kunden an einem ausgebuchten Tag „Auf die Warteliste setzen“ wählen.</Empty> : (
        <div className="space-y-3">
          {wait.data.map((w) => (
            <div key={w.id} className="card flex flex-wrap items-center gap-3">
              <div className="min-w-[200px] flex-1">
                <p className="font-semibold">{w.firstName} {w.lastName} <span className={`badge ml-2 ${w.status === "offen" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{w.status}</span></p>
                <p className="text-sm text-slate-500">{w.typeName} · {calName(w.calendarId)}{w.preferredDate && ` · Wunsch: ${formatDateDe(w.preferredDate)}`}</p>
                <p className="text-sm">{w.phone} · {w.email}</p>
                {w.note && <p className="text-sm italic">{w.note}</p>}
                <p className="text-xs text-slate-400">Eingetragen {formatDateTimeDe(w.createdAt)}</p>
              </div>
              {w.phone && <a className="btn-primary" href={`tel:${w.phone.replace(/[^+\d]/g, "")}`}>Anrufen</a>}
              {w.email && <a className="btn-secondary" href={`mailto:${w.email}?subject=${encodeURIComponent("Ihr Wunschtermin")}`}>E-Mail schreiben</a>}
              <button className="btn-secondary" onClick={() => updateDoc(doc(fbDb(), "waitlist", w.id), { status: "erledigt" })}>Erledigt</button>
              <button className="btn-ghost text-red-700" onClick={() => confirm("Eintrag löschen?") && deleteDoc(doc(fbDb(), "waitlist", w.id))}>Löschen</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

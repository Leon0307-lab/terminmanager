"use client";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import { useCalendars, useWaitlist } from "@/components/data";
import { Empty, PageTitle, Spinner, useToast } from "@/components/ui";
import { adminApi, errMsg } from "@/lib/api-client";
import { fbDb } from "@/lib/firebase-client";
import { formatDateDe, formatDateTimeDe } from "@/lib/time";

export default function WartelistePage() {
  const toast = useToast();
  const wait = useWaitlist();
  const cals = useCalendars();
  const calName = (id: string) => cals.data.find((c) => c.id === id)?.name ?? "";
  async function notify(id: string) {
    try {
      const r = await adminApi<{ mail: { sent: boolean; error?: string; skipped?: string } }>(`/api/admin/waitlist/${id}/notify`, { method: "POST" });
      toast(r.mail.sent ? "Benachrichtigung gesendet." : `Nicht gesendet: ${r.mail.error ?? r.mail.skipped}`, r.mail.sent ? "ok" : "error");
    } catch (e) { toast(errMsg(e), "error"); }
  }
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
              <button className="btn-primary" onClick={() => notify(w.id)}>Platz frei – benachrichtigen</button>
              <button className="btn-secondary" onClick={() => updateDoc(doc(fbDb(), "waitlist", w.id), { status: "erledigt" })}>Erledigt</button>
              <button className="btn-ghost text-red-700" onClick={() => confirm("Eintrag löschen?") && deleteDoc(doc(fbDb(), "waitlist", w.id))}>Löschen</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

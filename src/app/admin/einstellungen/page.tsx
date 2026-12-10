"use client";
import { addDoc, collection, doc, orderBy, limit, setDoc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { QrImage } from "@/components/Codes";
import { useCalendars } from "@/components/data";
import { Card, Field, PageTitle, useToast } from "@/components/ui";
import { adminFile, errMsg } from "@/lib/api-client";
import { fbDb } from "@/lib/firebase-client";
import { useCollection, useDocument } from "@/lib/hooks";
import { newSlug, newToken } from "@/lib/ids";
import { DEFAULT_AVAILABILITY } from "@/lib/slots";
import { formatDateTimeDe } from "@/lib/time";
import type { BusinessSettings } from "@/lib/types";

interface AuditRow { id: string; ts: number; actor: string; action: string; entityId: string }

export default function EinstellungenPage() {
  const toast = useToast();
  const cals = useCalendars();
  const remote = useDocument<BusinessSettings>("settings/main");
  const [b, setB] = useState<BusinessSettings>({ businessName: "", address: "", phone: "", email: "", website: "", icsToken: "" });
  useEffect(() => { if (remote.data) setB(remote.data); }, [remote.data]);
  const audit = useCollection<AuditRow>("auditLog", () => [orderBy("ts", "desc"), limit(40)]);
  const origin = typeof location !== "undefined" ? location.origin : "";

  async function saveBusiness() {
    try { await setDoc(doc(fbDb(), "settings", "main"), b); toast("Gespeichert."); } catch (e) { toast(errMsg(e), "error"); }
  }
  async function addCalendar() {
    try {
      const ref = await addDoc(collection(fbDb(), "calendars"), { name: "Neuer Kalender", kind: "beruflich", color: "#7c3aed", bookable: false, slug: newSlug(), ownerUid: null, memberUids: [], createdAt: Date.now() });
      await setDoc(doc(fbDb(), "availability", ref.id), DEFAULT_AVAILABILITY);
    } catch (e) { toast(errMsg(e), "error"); }
  }
  const patchCal = (id: string, p: object) => updateDoc(doc(fbDb(), "calendars", id), p).catch((e) => toast(errMsg(e), "error"));
  const icsUrl = b.icsToken ? `${origin}/api/export/ics?k=${b.icsToken}` : "";

  return (
    <>
      <PageTitle title="Einstellungen" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold">Betrieb (erscheint auf Terminzetteln und in E-Mails)</h2>
          <Field label="Name"><input className="input" value={b.businessName} onChange={(e) => setB({ ...b, businessName: e.target.value })} /></Field>
          <Field label="Adresse"><input className="input" value={b.address} onChange={(e) => setB({ ...b, address: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Telefon"><input className="input" value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} /></Field>
            <Field label="E-Mail"><input className="input" value={b.email} onChange={(e) => setB({ ...b, email: e.target.value })} /></Field>
          </div>
          <Field label="Webseite"><input className="input" value={b.website} onChange={(e) => setB({ ...b, website: e.target.value })} /></Field>
          <button className="btn-primary" onClick={saveBusiness}>Speichern</button>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Kalenderexport (ICS-Abo)</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Diesen geheimen Link in Google Kalender, Outlook oder Apple Kalender als Abo hinzufügen. Wer den Link kennt, sieht die Termine – bei Verdacht auf Weitergabe neuen Link erzeugen.</p>
          <input className="input font-mono text-xs" readOnly value={icsUrl} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" disabled={!icsUrl} onClick={() => navigator.clipboard.writeText(icsUrl).then(() => toast("Link kopiert."))}>Link kopieren</button>
            <button className="btn-secondary" onClick={() => confirm("Neuen Link erzeugen? Der alte funktioniert dann nicht mehr.") && setDoc(doc(fbDb(), "settings", "main"), { ...b, icsToken: newToken(32) }, { merge: true })}>Neuen Link erzeugen</button>
          </div>
          <hr className="border-slate-200 dark:border-slate-800" />
          <h2 className="font-semibold">Datensicherung</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Täglich um 02:00 UTC legt Vercel Cron automatisch ein Backup in Firestore ab (die letzten 14 bleiben). Das schützt vor versehentlichem Löschen, nicht vor dem Verlust des Projekts – deshalb zusätzlich regelmäßig:</p>
          <button className="btn-secondary" onClick={() => adminFile("/api/admin/backup", { download: true, filename: "terminmanager-backup.json" }).catch((e) => toast(errMsg(e), "error"))}>Backup jetzt herunterladen (JSON)</button>
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Kalender und persönliche Buchungs-QR-Codes</h2><button className="btn-secondary" onClick={addCalendar}>+ Kalender</button></div>
          {cals.data.map((c) => {
            const url = `${origin}/buchen?k=${c.slug}`;
            return (
              <div key={c.id} className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="grid min-w-[260px] flex-1 gap-3 sm:grid-cols-2">
                  <Field label="Name"><input className="input" defaultValue={c.name} onBlur={(e) => patchCal(c.id, { name: e.target.value })} /></Field>
                  <Field label="Art"><select className="input" defaultValue={c.kind} onChange={(e) => patchCal(c.id, { kind: e.target.value })}><option value="beruflich">Beruflich</option><option value="privat">Privat</option></select></Field>
                  <Field label="Farbe"><input type="color" className="h-10 w-16 rounded border" defaultValue={c.color} onBlur={(e) => patchCal(c.id, { color: e.target.value })} /></Field>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={c.bookable} onChange={(e) => patchCal(c.id, { bookable: e.target.checked })} />Öffentlich buchbar (QR-Code aktiv)</label>
                </div>
                {c.bookable && (
                  <div className="flex items-center gap-3">
                    <QrImage value={url} size={110} className="rounded border border-slate-200" />
                    <div className="space-y-2">
                      <p className="max-w-[220px] break-all text-xs text-slate-500">{url}</p>
                      <button className="btn-secondary" onClick={() => adminFile(`/api/admin/booking-poster?calendarId=${c.id}`).catch((e) => toast(errMsg(e), "error"))}>Aushang (A4-PDF)</button>
                      <button className="btn-ghost block text-xs" onClick={() => confirm("Neuen Buchungs-Code erzeugen? Gedruckte QR-Codes werden ungültig.") && patchCal(c.id, { slug: newSlug() })}>Code erneuern</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <p className="text-xs text-slate-500">Mitarbeiter mit eigenen Kalendern: Jeder Kalender hat bereits <code>memberUids</code> und eigene Verfügbarkeit. Für Mitarbeiter-Logins müssen nur Rollen-Claims und Regeln ergänzt werden (siehe README).</p>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Änderungsprotokoll (letzte 40)</h2>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {audit.data.map((r) => <tr key={r.id}><td className="py-1.5 pr-3 whitespace-nowrap text-slate-500">{formatDateTimeDe(r.ts)}</td><td className="pr-3">{r.actor}</td><td className="pr-3 font-medium">{r.action}</td><td className="font-mono text-xs">{r.entityId}</td></tr>)}
            </tbody></table>
            {audit.data.length === 0 && <p className="text-sm text-slate-500">Noch keine Einträge.</p>}
          </div>
        </Card>
      </div>
    </>
  );
}

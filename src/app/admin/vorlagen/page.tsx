"use client";
import { doc, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Card, Field, PageTitle, useToast } from "@/components/ui";
import { errMsg } from "@/lib/api-client";
import { fbDb } from "@/lib/firebase-client";
import { useDocument } from "@/lib/hooks";
import { DEFAULT_TEMPLATES, PLACEHOLDERS, TEMPLATE_LABEL, renderTemplate } from "@/lib/templates";
import type { EmailTemplate, TemplateKey } from "@/lib/types";

const KEYS: TemplateKey[] = ["confirmation", "change", "cancel", "waitlist"];
const SAMPLE: Record<string, string> = {
  vorname: "Max", nachname: "Mustermann", datum: "Donnerstag, 10.12.2026", uhrzeit: "09:00 – 09:30", dauer: "30", terminart: "Erstberatung", termin_id: "TM-7K4Q9X2M",
  anliegen: "Netzwerk einrichten", link: "https://beispiel.de/termin/TM-7K4Q9X2M?t=…", buchungslink: "https://beispiel.de/buchen?k=…", firma: "Avdija IT & Digitalservice", adresse: "Am Brinkhof 2, 33813 Oerlinghausen", telefon: "Tel. 0172 7853555",
};

export default function VorlagenPage() {
  const toast = useToast();
  const [key, setKey] = useState<TemplateKey>("confirmation");
  const remote = useDocument<EmailTemplate>(`emailTemplates/${key}`);
  const [t, setT] = useState<EmailTemplate>(DEFAULT_TEMPLATES.confirmation);
  useEffect(() => { if (!remote.loading) setT({ ...DEFAULT_TEMPLATES[key], ...(remote.data ?? {}) }); }, [remote.data, remote.loading, key]);
  async function save() {
    try { await setDoc(doc(fbDb(), "emailTemplates", key), t); toast("Vorlage gespeichert."); } catch (e) { toast(errMsg(e), "error"); }
  }
  return (
    <>
      <PageTitle title="E-Mail-Vorlagen"><button className="btn-primary" onClick={save}>Speichern</button></PageTitle>
      <div className="mb-4 flex flex-wrap gap-2">{KEYS.map((k) => <button key={k} onClick={() => setKey(k)} className={key === k ? "btn-primary" : "btn-secondary"}>{TEMPLATE_LABEL[k]}</button>)}</div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <Field label="Betreff"><input className="input" value={t.subject} onChange={(e) => setT({ ...t, subject: e.target.value })} /></Field>
          <Field label="Text"><textarea className="input min-h-[320px] font-mono text-xs" value={t.body} onChange={(e) => setT({ ...t, body: e.target.value })} /></Field>
          <button className="btn-ghost" onClick={() => setT(DEFAULT_TEMPLATES[key])}>Auf Standard zurücksetzen</button>
          <details className="text-xs text-slate-600 dark:text-slate-300"><summary className="cursor-pointer font-semibold">Verfügbare Platzhalter</summary>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">{PLACEHOLDERS.map((p) => <li key={p.key}><code>{`{{${p.key}}}`}</code> – {p.label}</li>)}</ul>
          </details>
        </Card>
        <Card>
          <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Vorschau (Beispieldaten)</p>
          <p className="mb-3 rounded bg-slate-100 p-2 text-sm font-semibold dark:bg-slate-800">{renderTemplate(t.subject, SAMPLE)}</p>
          <pre className="whitespace-pre-wrap text-sm">{renderTemplate(t.body, SAMPLE)}</pre>
          {key !== "cancel" && key !== "waitlist" && <p className="mt-3 text-xs text-slate-500">📎 Anhang: Terminbestaetigung-TM-….pdf (A4 mit QR-Code und Barcode)</p>}
        </Card>
      </div>
    </>
  );
}

"use client";
import { addDoc, collection, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { useMemo, useState } from "react";
import { useAppointmentsRange, usePersons } from "@/components/data";
import { Empty, Field, Modal, PageTitle, Spinner, useToast } from "@/components/ui";
import { errMsg } from "@/lib/util";
import { upsertPerson } from "@/lib/db";
import { fbDb } from "@/lib/firebase-client";
import { formatDateDe, utcMsToZoned } from "@/lib/time";
import type { Person } from "@/lib/types";

const blank = { firstName: "", lastName: "", phone: "", email: "", notes: "" };

export default function PersonenPage() {
  const toast = useToast();
  const persons = usePersons();
  const all = useAppointmentsRange(0, 4102444800000);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<(Partial<Person> & typeof blank) | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => {
    const s = q.toLowerCase();
    return persons.data.filter((p) => !s || [p.firstName, p.lastName, p.email, p.phone].join(" ").toLowerCase().includes(s));
  }, [persons.data, q]);
  const history = (p: Person) => all.data.filter((a) => a.personId === p.id || (p.email && a.email === p.email)).sort((a, b) => b.startMs - a.startMs);

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      const data = { firstName: edit.firstName.trim(), lastName: edit.lastName.trim(), phone: edit.phone.trim(), email: edit.email.trim().toLowerCase(), notes: edit.notes };
      if (!data.firstName && !data.lastName) throw new Error("Bitte Vor- oder Nachnamen eingeben.");
      if (edit.id) await updateDoc(doc(fbDb(), "persons", edit.id), data);
      else await addDoc(collection(fbDb(), "persons"), { ...data, createdAt: Date.now() });
      toast("Gespeichert.");
      setEdit(null);
    } catch (e) { toast(errMsg(e), "error"); } finally { setBusy(false); }
  }
  async function importFromAppointments() {
    try {
      let n = 0;
      const seen = new Set(persons.data.map((p) => p.email.toLowerCase()));
      for (const a of all.data) {
        const email = a.email.trim().toLowerCase();
        if (!email || seen.has(email) || (!a.firstName && !a.lastName)) continue;
        seen.add(email);
        await upsertPerson({ firstName: a.firstName, lastName: a.lastName, phone: a.phone, email });
        n++;
      }
      toast(n ? `${n} Person(en) übernommen.` : "Keine neuen Personen gefunden.");
    } catch (e) { toast(errMsg(e), "error"); }
  }
  async function remove() {
    if (!edit?.id || !confirm("Person löschen? Bestehende Termine bleiben erhalten.")) return;
    await deleteDoc(doc(fbDb(), "persons", edit.id));
    setEdit(null);
  }
  if (persons.loading) return <Spinner />;
  return (
    <>
      <PageTitle title="Personen"><button className="btn-secondary" onClick={importFromAppointments}>Aus Terminen übernehmen</button><button className="btn-primary" onClick={() => setEdit({ ...blank })}>+ Neue Person</button></PageTitle>
      <input className="input mb-4 max-w-md" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length === 0 ? <Empty>Noch keine Personen. Über „Aus Terminen übernehmen“ werden Personen aus vorhandenen Terminen angelegt.</Empty> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200 dark:border-slate-800"><tr><th className="table-th">Name</th><th className="table-th">Telefon</th><th className="table-th">E-Mail</th><th className="table-th">Termine</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => setEdit({ ...blank, ...p })}>
                  <td className="table-td font-medium">{p.lastName}, {p.firstName}</td><td className="table-td">{p.phone}</td><td className="table-td">{p.email}</td><td className="table-td">{history(p).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Modal title={edit.id ? "Person bearbeiten" : "Neue Person"} onClose={() => setEdit(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Vorname"><input className="input" value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} /></Field>
            <Field label="Nachname"><input className="input" value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} /></Field>
            <Field label="Telefon"><input className="input" type="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="E-Mail"><input className="input" type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          </div>
          <div className="mt-3"><Field label="Notizen"><textarea className="input min-h-[80px]" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field></div>
          {edit.id && (
            <div className="mt-4">
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Terminhistorie</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                {history(edit as Person).map((a) => <li key={a.id}>{formatDateDe(utcMsToZoned(a.startMs).date)} {utcMsToZoned(a.startMs).time} · {a.typeName || a.title} · <span className="font-mono text-xs">{a.id}</span> · {a.status}</li>)}
                {history(edit as Person).length === 0 && <li className="text-slate-500">Keine Termine.</li>}
              </ul>
            </div>
          )}
          <div className="mt-4 flex justify-between">
            {edit.id ? <button className="btn-ghost text-red-700" onClick={remove}>Löschen</button> : <span />}
            <div className="flex gap-2"><button className="btn-secondary" onClick={() => setEdit(null)}>Abbrechen</button><button className="btn-primary" disabled={busy} onClick={save}>Speichern</button></div>
          </div>
        </Modal>
      )}
    </>
  );
}

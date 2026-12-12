"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addDoc, collection } from "firebase/firestore";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { BarcodeSvg, QrImage } from "@/components/Codes";
import { Field, Spinner, cx } from "@/components/ui";
import {
  ConflictError, appBase, createAppointment, getAvailability, getBusiness, getCalendarBySlug, getPublicTypes, slotsFor,
} from "@/lib/db";
import { fbDb } from "@/lib/firebase-client";
import { buildSlipPdf } from "@/lib/pdf";
import { addDays, addMonths, formatDateLongDe, formatDateTimeDe, monthName, startOfMonth, todayStr, utcMsToZoned, weekdayOf } from "@/lib/time";
import type { Appointment, AppointmentType, BusinessSettings, CalendarDoc } from "@/lib/types";
import { asset, errMsg, openPdf } from "@/lib/util";

interface Config {
  calendar: CalendarDoc;
  business: BusinessSettings;
  types: AppointmentType[];
  maxAdvanceDays: number;
  timezone: string;
}
interface Slot {
  startMs: number;
  time: string;
}

const EMPTY = { firstName: "", lastName: "", phone: "", email: "", reason: "", consent: false, website: "" };

export function BookingFlow() {
  const k = useSearchParams().get("k") ?? "";
  const [config, setConfig] = useState<Config | null>(null);
  const [loadError, setLoadError] = useState("");
  const [typeId, setTypeId] = useState("");
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [waitlistDone, setWaitlistDone] = useState(false);

  useEffect(() => {
    if (!k) return setLoadError("Es fehlt der persönliche Buchungslink. Bitte scannen Sie den QR-Code erneut.");
    (async () => {
      const calendar = await getCalendarBySlug(k);
      if (!calendar) throw new Error("Dieser Buchungslink ist ungültig oder die Online-Buchung ist deaktiviert.");
      const [business, types, cfg] = await Promise.all([getBusiness(), getPublicTypes(calendar.id), getAvailability(calendar.id)]);
      setConfig({ calendar, business, types, maxAdvanceDays: cfg.maxAdvanceDays, timezone: cfg.timezone });
    })().catch((e) => setLoadError(errMsg(e)));
  }, [k]);

  const type = config?.types.find((t) => t.id === typeId) ?? null;

  const loadSlots = useCallback(async () => {
    if (!typeId || !date || !config || !type) return;
    setSlotsLoading(true);
    setSlot(null);
    setSlots(null);
    try {
      const r = await slotsFor(config.calendar, date, type.durationMin);
      setSlots(r.map((x) => ({ startMs: x.startMs, time: x.time })));
    } catch (e) {
      setError(errMsg(e));
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, typeId, date]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!slot || !type || !config) return;
    setBusy(true);
    setError("");
    try {
      if (form.website) throw new Error("Anfrage abgelehnt."); // Honeypot
      if (!form.consent) throw new Error("Bitte stimme der Datenverarbeitung zu.");
      const r = await createAppointment({
        calendarId: config.calendar.id, typeId: type.id, typeName: type.name, startMs: slot.startMs, durationMin: type.durationMin,
        status: "gebucht", firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(), reason: form.reason.trim(), source: "public",
      });
      setBooked(r);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(errMsg(err));
      // Bei Konflikt Zeiten neu laden, damit die Auswahl aktuell ist
      if (err instanceof ConflictError) void loadSlots();
    } finally {
      setBusy(false);
    }
  }

  async function joinWaitlist() {
    setBusy(true);
    setError("");
    try {
      if (form.website) return setWaitlistDone(true); // Honeypot: stillschweigend verwerfen
      if (!type || !config) return;
      await addDoc(collection(fbDb(), "waitlist"), {
        calendarId: config.calendar.id, typeId: type.id, typeName: type.name, firstName: form.firstName.trim(), lastName: form.lastName.trim(),
        phone: form.phone.trim(), email: form.email.trim().toLowerCase(), preferredDate: date, note: form.reason.trim(), status: "offen", createdAt: Date.now(),
      });
      setWaitlistDone(true);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <header className="mb-6 flex items-center justify-between gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset("/logo.png")} alt={config?.business.businessName ?? "Logo"} className="h-16 w-auto rounded-lg bg-white" />
      <div className="text-right text-xs text-slate-500">
        <p className="font-semibold text-slate-700 dark:text-slate-200">{config?.business.businessName}</p>
        <p>{config?.business.address}</p>
      </div>
    </header>
  );

  if (loadError) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{loadError}</p>
      </main>
    );
  }
  if (!config) return <Spinner />;

  if (booked) {
    const link = `${appBase()}/termin/?k=${encodeURIComponent(booked.key)}`;
    const z = utcMsToZoned(booked.startMs, config.timezone);
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        {header}
        <div className="card text-center">
          <p className="text-4xl">✅</p>
          <h1 className="mt-2 text-2xl font-bold">Termin gebucht</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            {formatDateLongDe(z.date)}, {z.time} Uhr · {booked.typeName}
          </p>
          <div className="mx-auto mt-5 max-w-xs rounded-xl border-2 border-brand-600 bg-brand-50 p-4 dark:bg-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Ihre Termin-ID</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-wider">{booked.id}</p>
          </div>
          <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <QrImage value={link} size={168} className="rounded-lg border border-slate-200" />
            <div className="w-full max-w-[280px]">
              <BarcodeSvg value={booked.id} height={72} className="rounded border border-slate-200" />
              <p className="mt-1 font-mono text-xs text-slate-500">{booked.id}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
            Bitte speichern Sie den Terminzettel (PDF) oder machen Sie einen Screenshot dieser Seite. Mit dem QR-Code kommen Sie jederzeit wieder zu Ihrem Termin.
          </p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <button
              className="btn-primary"
              onClick={() =>
                openPdf(() => buildSlipPdf([booked], { business: config.business, appUrl: appBase(), tz: config.timezone, calendars: { [config.calendar.id]: config.calendar } }), `Terminzettel-${booked.id}.pdf`).catch((e) => setError(errMsg(e)))
              }
            >
              Terminzettel (PDF) öffnen
            </button>
            <Link className="btn-secondary" href={`/termin/?k=${encodeURIComponent(booked.key)}`}>Termin ansehen / absagen</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      {header}
      <h1 className="text-2xl font-bold tracking-tight">Termin buchen</h1>
      <p className="mb-6 text-sm text-slate-600 dark:text-slate-300">{config.calendar.name} · ohne Konto, in wenigen Schritten.</p>

      {/* 1. Terminart */}
      <section className="card mb-4">
        <h2 className="mb-3 font-semibold"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">1</span>Terminart</h2>
        {config.types.length === 0 && <p className="text-sm text-slate-500">Zurzeit sind keine Terminarten buchbar.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {config.types.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTypeId(t.id); setSlot(null); }}
              className={cx("rounded-xl border-2 p-3 text-left transition", typeId === t.id ? "border-brand-600 bg-brand-50 dark:bg-slate-800" : "border-slate-200 hover:border-brand-300 dark:border-slate-700")}
            >
              <span className="block font-semibold">{t.name}</span>
              <span className="block text-xs text-slate-500">{t.durationMin} Minuten</span>
              {t.description && <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">{t.description}</span>}
            </button>
          ))}
        </div>
      </section>

      {/* 2. Datum und Uhrzeit */}
      {type && (
        <section className="card mb-4">
          <h2 className="mb-3 font-semibold"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">2</span>Datum und Uhrzeit</h2>
          <MonthPicker value={date} onChange={setDate} maxAdvanceDays={config.maxAdvanceDays} tz={config.timezone} />
          {date && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium">{formatDateLongDe(date)}</p>
              {slotsLoading && <p className="text-sm text-slate-500">Verfügbare Zeiten werden geladen …</p>}
              {slots && slots.length === 0 && !slotsLoading && (
                <div className="rounded-xl bg-slate-100 p-4 text-sm dark:bg-slate-800">
                  <p className="font-medium">An diesem Tag sind keine Termine frei.</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">Wähle einen anderen Tag oder trage dich unten in die Warteliste ein.</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots?.map((s) => (
                  <button
                    key={s.startMs}
                    type="button"
                    onClick={() => setSlot(s)}
                    className={cx("rounded-lg border-2 py-2 text-sm font-semibold transition", slot?.startMs === s.startMs ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 hover:border-brand-400 dark:border-slate-700")}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Angaben bzw. Warteliste */}
      {type && date && slots && !slotsLoading && (slot || slots.length === 0) && (
        <form onSubmit={submit} className="card mb-4 space-y-3">
          <h2 className="font-semibold">
            <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">3</span>
            {slot ? "Ihre Angaben" : "Warteliste"}
          </h2>
          {slot && (
            <p className="rounded-lg bg-brand-50 p-3 text-sm dark:bg-slate-800">
              <strong>{type.name}</strong> · {formatDateTimeDe(slot.startMs, config.timezone)} · {type.durationMin} Min.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Vorname"><input className="input" required maxLength={80} autoComplete="given-name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Field>
            <Field label="Nachname"><input className="input" required maxLength={80} autoComplete="family-name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Field>
            <Field label="Telefonnummer"><input className="input" required type="tel" maxLength={40} autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="E-Mail"><input className="input" required type="email" maxLength={200} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          </div>
          <Field label={slot ? "Anliegen" : "Anmerkung"}>
            <textarea className="input min-h-[96px]" maxLength={1000} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Worum geht es?" />
          </Field>
          {/* Honeypot: für Menschen unsichtbar */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" required className="mt-1 h-4 w-4" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            <span>Ich stimme der Verarbeitung meiner Angaben zur Terminvergabe zu. Details in der <Link href="/datenschutz/" className="text-brand-600 underline" target="_blank">Datenschutzerklärung</Link>.</span>
          </label>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {slot ? (
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Wird gebucht …" : "Verbindlich buchen"}</button>
          ) : waitlistDone ? (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Du stehst auf der Warteliste. Wir melden uns, sobald ein Termin frei ist.</p>
          ) : (
            <button type="button" className="btn-primary w-full" disabled={busy || !form.consent || !form.firstName || !form.lastName || !form.phone || !form.email} onClick={joinWaitlist}>
              {busy ? "Wird eingetragen …" : "Auf die Warteliste setzen"}
            </button>
          )}
        </form>
      )}
      {error && !(type && date && slots) && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <footer className="mt-8 flex justify-center gap-4 text-xs text-slate-500">
        <Link href="/impressum/" className="hover:underline">Impressum</Link>
        <Link href="/datenschutz/" className="hover:underline">Datenschutz</Link>
      </footer>
    </main>
  );
}

function MonthPicker({ value, onChange, maxAdvanceDays, tz }: { value: string; onChange: (d: string) => void; maxAdvanceDays: number; tz: string }) {
  const today = todayStr(Date.now(), tz);
  const [month, setMonth] = useState(startOfMonth(value || today));
  const maxDate = addDays(today, maxAdvanceDays);
  const first = month;
  const lead = (weekdayOf(first) + 6) % 7; // Montag = 0
  const days = useMemo(() => {
    const out: (string | null)[] = Array(lead).fill(null);
    const next = addMonths(first, 1);
    for (let d = first; d < next; d = addDays(d, 1)) out.push(d);
    return out;
  }, [first, lead]);
  const m0 = Number(month.slice(5, 7)) - 1;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="btn-ghost px-3" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= startOfMonth(today)} aria-label="Vorheriger Monat">‹</button>
        <p className="font-semibold">{monthName(m0)} {month.slice(0, 4)}</p>
        <button type="button" className="btn-ghost px-3" onClick={() => setMonth(addMonths(month, 1))} disabled={addMonths(month, 1) > maxDate} aria-label="Nächster Monat">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d, i) =>
          d === null ? <span key={`e${i}`} /> : (
            <button
              key={d}
              type="button"
              disabled={d < today || d > maxDate}
              onClick={() => onChange(d)}
              className={cx(
                "aspect-square rounded-lg text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-30",
                d === value ? "bg-brand-600 text-white" : "hover:bg-brand-50 dark:hover:bg-slate-800",
                d === today && d !== value && "ring-1 ring-brand-400",
              )}
            >
              {Number(d.slice(8))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

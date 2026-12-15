"use client";
// Check-in per Barcode/QR: Scanner (USB/Bluetooth tippt wie eine Tastatur) oder Kamera.
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { BarcodeSvg } from "@/components/Codes";
import { nameOf } from "@/components/AppointmentModal";
import { PageTitle, StatusBadge, useToast } from "@/components/ui";
import { callAppointment, audit, findAppointment, updateAppointment } from "@/lib/db";
import { fbAuth } from "@/lib/firebase-client";
import { formatDateLongDe, utcMsToZoned } from "@/lib/time";
import { STATUS_LABEL, type Appointment, type AppointmentStatus } from "@/lib/types";
import { errMsg } from "@/lib/util";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const ls = (k: string, d = "") => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignorieren */ } };

export default function ScanPage() {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [appt, setAppt] = useState<Appointment | null>(null);
  const [msg, setMsg] = useState("");
  const [raw, setRaw] = useState("");
  const [auto, setAuto] = useState(false);
  const [counter, setCounter] = useState("Schalter 1");
  const [cam, setCam] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => { setAuto(ls("scanAuto") === "1"); setCounter(ls("counter", "Schalter 1")); }, []);
  useEffect(() => { input.current?.focus(); }, [appt]);

  const setStatus = useCallback(async (a: Appointment, status: AppointmentStatus) => {
    try {
      const r = await updateAppointment(a.key, { status });
      setAppt(r.appointment);
      void audit(fbAuth().currentUser?.email ?? "admin", `status.${status}`, a.id);
      toast(`${a.id}: ${STATUS_LABEL[status]}`);
    } catch (e) { toast(errMsg(e), "error"); }
  }, [toast]);

  const lookup = useCallback(async (code: string) => {
    setMsg("");
    setRaw(code.trim());
    try {
      const a = await findAppointment(code);
      if (!a) { setAppt(null); setMsg(`Kein Termin gefunden für „${code.trim()}“. Prüfe Tastaturlayout des Scanners (Y/Z, Bindestrich) oder gib die Termin-ID von Hand ein.`); return; }
      try { navigator.vibrate?.(60); } catch { /* ignorieren */ }
      setAppt(a);
      if (auto && (a.status === "gebucht" || a.status === "bestaetigt")) await setStatus(a, "erschienen");
    } catch (e) { setMsg(errMsg(e)); }
  }, [auto, setStatus]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = code;
    setCode("");
    void lookup(c);
  }

  // Hardware-Scanner (tippen wie eine Tastatur): auch ohne Fokus im Eingabefeld erkennen.
  // Schnelle Tastenfolge + Enter = Scan. Eingaben in anderen Feldern bleiben unberührt.
  useEffect(() => {
    let buf = "";
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      const own = t === input.current;
      if (!own && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const now = Date.now();
      if (now - last > 120) buf = "";
      last = now;
      if (e.key === "Enter") {
        if (!own && buf.length >= 6) { e.preventDefault(); void lookup(buf); }
        buf = "";
      } else if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lookup]);

  // Kamera-Scan: eingebauter BarcodeDetector (Chrome/Android) oder ZXing (alle anderen Browser, auch iPad/Safari, Firefox, Windows)
  useEffect(() => {
    if (!cam) return;
    let stopped = false;
    let cleanup: () => void = () => undefined;
    let last = "";
    let lastAt = 0;
    const found = (v: string) => {
      if (v && (v !== last || Date.now() - lastAt > 4000)) { last = v; lastAt = Date.now(); void lookup(v); }
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Kamerazugriff erfordert HTTPS und einen aktuellen Browser.");
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        if (BD && video.current) {
          const det = new BD({ formats: ["code_128", "qr_code"] });
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          video.current.srcObject = stream;
          await video.current.play();
          cleanup = () => stream.getTracks().forEach((t) => t.stop());
          while (!stopped && video.current) {
            const res = await det.detect(video.current).catch(() => []);
            if (res[0]) found(res[0].rawValue);
            await new Promise((r) => setTimeout(r, 250));
          }
          return;
        }
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const { BarcodeFormat, DecodeHintType } = await import("@zxing/library");
        const hints = new Map<DecodeHintType, unknown>();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints);
        const controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, (result) => {
          if (result) found(result.getText());
        });
        if (stopped) controls.stop();
        cleanup = () => controls.stop();
      } catch (e) {
        if (!stopped) { setMsg(`Kamera nicht verfügbar: ${errMsg(e)}`); setCam(false); }
      }
    })();
    return () => { stopped = true; cleanup(); };
  }, [cam, lookup]);

  const z = appt ? utcMsToZoned(appt.startMs) : null;
  const today = z && z.date === utcMsToZoned(Date.now()).date;
  return (
    <>
      <PageTitle title="Scan / Check-in" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-4">
          <form onSubmit={submit} className="space-y-2">
            <label className="text-sm font-semibold">Barcode scannen oder Termin-ID eingeben</label>
            <input ref={input} className="input font-mono text-lg" autoFocus autoComplete="off" placeholder="TM-XXXXXXXX" value={code} onChange={(e) => setCode(e.target.value)} />
            <p className="text-xs text-slate-500">USB-/Bluetooth-Scanner: Feld anklicken und scannen – der Scanner sendet Enter automatisch.</p>
          </form>
          <button className="btn-secondary" onClick={() => setCam((c) => !c)}>{cam ? "Kamera aus" : "📷 Kamera-Scan starten"}</button>
          {cam && <video ref={video} className="w-full rounded-xl bg-black" muted playsInline />}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); lsSet("scanAuto", e.target.checked ? "1" : "0"); }} /> Beim Scan automatisch „Erschienen“ setzen</label>
          <label className="block text-sm">Schalter / Raum für Aufrufe
            <input className="input mt-1" value={counter} onChange={(e) => { setCounter(e.target.value); lsSet("counter", e.target.value); }} />
          </label>
          {raw && <p className="text-xs text-slate-500">Zuletzt empfangen: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">{raw}</code></p>}
          {msg && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{msg}</p>}
        </div>

        <div className="card">
          {!appt || !z ? <p className="text-sm text-slate-500">Noch kein Termin gescannt.</p> : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-2xl font-bold">{appt.id}</p>
                  <p className="text-lg font-semibold">{nameOf(appt)}</p>
                </div>
                <StatusBadge status={appt.status} />
              </div>
              <p className="text-sm">{formatDateLongDe(z.date)}, {z.time} Uhr · {appt.durationMin} Min. · {appt.typeName || "–"}</p>
              {!today && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Achtung: Dieser Termin ist nicht heute.</p>}
              {appt.status === "abgesagt" && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">Dieser Termin wurde abgesagt.</p>}
              {appt.reason && <p className="text-sm text-slate-600 dark:text-slate-300">Anliegen: {appt.reason}</p>}
              {appt.notes && <p className="text-sm italic">Notiz: {appt.notes}</p>}
              <BarcodeSvg value={appt.id} height={44} className="rounded border border-slate-200" />
              <div className="grid grid-cols-2 gap-2">
                <button className="btn-primary" onClick={() => setStatus(appt, "erschienen")}>✅ Erschienen</button>
                <button className="btn-primary" onClick={() => callAppointment(appt.id, counter).then(() => toast(`${appt.id} aufgerufen`)).catch((e) => toast(errMsg(e), "error"))}>🔔 Aufrufen</button>
                <button className="btn-secondary" onClick={() => setStatus(appt, "abgeschlossen")}>🏁 Fertig / Abgeschlossen</button>
                <button className="btn-secondary" onClick={() => setStatus(appt, "bestaetigt")}>Bestätigt</button>
                <button className="btn-ghost col-span-2 text-red-700" onClick={() => confirm("Termin absagen?") && setStatus(appt, "abgesagt")}>Absagen</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

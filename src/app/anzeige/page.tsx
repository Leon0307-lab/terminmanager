"use client";
// Öffentliche Aufrufanzeige für den Bildschirm im Wartebereich. Zeigt nur Termin-IDs und Schalter.
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { germanVoices, playChime, speakCall, unlockAudio, unlockSpeech } from "@/lib/beep";
import type { CallDoc } from "@/lib/db";
import { fbDb } from "@/lib/firebase-client";
import { asset } from "@/lib/util";

export default function AnzeigePage() {
  const [calls, setCalls] = useState<CallDoc[]>([]);
  const [error, setError] = useState("");
  const [sound, setSound] = useState(false);
  const [flash, setFlash] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const first = useRef(true);
  const soundRef = useRef(false);
  soundRef.current = sound;
  const [voice, setVoice] = useState(true);
  const voiceRef = useRef(true);
  voiceRef.current = voice;
  const [voiceName, setVoiceName] = useState("");
  const voiceNameRef = useRef("");
  voiceNameRef.current = voiceName;
  const [voiceList, setVoiceList] = useState<string[]>([]);
  useEffect(() => {
    try { setVoice(localStorage.getItem("voice") !== "0"); setVoiceName(localStorage.getItem("voiceName") ?? ""); } catch { /* ignorieren */ }
    const load = () => setVoiceList(germanVoices().map((v) => v.name));
    load();
    window.speechSynthesis?.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", load);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const q = query(collection(fbDb(), "calls"), orderBy("ts", "desc"), limit(7));
    return onSnapshot(
      q,
      (snap) => {
        setError("");
        setCalls(snap.docs.map((d) => ({ ...(d.data() as Omit<CallDoc, "id">), id: d.id })));
        // Erste Lieferung = Altbestand, kein Ton. Danach jeder neue Aufruf.
        const fresh = snap.docChanges().some((c) => c.type === "added");
        if (first.current) first.current = false;
        else if (fresh) {
          setFlash((n) => n + 1);
          if (soundRef.current) {
            playChime();
            const c = snap.docs[0]?.data() as { number?: string; counter?: string } | undefined;
            // Ansage erst nach dem Signalton (ca. 2 Sekunden)
            if (voiceRef.current && c?.number) setTimeout(() => speakCall(c.number!, c.counter ?? "", 2, voiceNameRef.current), 2200);
          }
        }
      },
      (e) => setError(e.message),
    );
  }, []);

  const [current, ...older] = calls;
  return (
    <main className="min-h-screen bg-slate-950 text-white" onClick={() => { if (!sound) { setSound(unlockAudio()); unlockSpeech(); } }}>
      <header className="flex items-center justify-between gap-4 px-8 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset("/logo.png")} alt="Logo" className="h-14 w-auto rounded-lg bg-white p-1" />
        <p className="text-4xl font-bold tabular-nums">{now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</p>
      </header>

      <section className="mx-auto grid max-w-7xl gap-8 px-8 pb-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <p className="mb-3 text-2xl font-semibold uppercase tracking-widest text-sky-300">Jetzt aufgerufen</p>
          {current ? (
            <div key={flash} className="call-pop rounded-3xl border-4 border-sky-400 bg-gradient-to-br from-sky-600 to-indigo-700 px-8 py-14 text-center shadow-2xl">
              <p className="font-mono text-[clamp(3rem,10vw,9rem)] font-extrabold leading-none tracking-wider">{current.number}</p>
              {current.counter && <p className="mt-8 text-[clamp(1.5rem,4vw,3.5rem)] font-semibold">bitte zu <span className="rounded-xl bg-white px-4 py-1 text-indigo-800">{current.counter}</span></p>}
            </div>
          ) : (
            <div className="rounded-3xl border-4 border-dashed border-slate-700 px-8 py-24 text-center text-3xl text-slate-400">Bitte warten – es wurde noch niemand aufgerufen.</div>
          )}
        </div>

        <aside>
          <p className="mb-3 text-2xl font-semibold uppercase tracking-widest text-slate-400">Zuletzt</p>
          <ul className="space-y-3">
            {older.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-2xl bg-slate-800 px-5 py-4">
                <span className="font-mono text-2xl font-bold tracking-wide">{c.number}</span>
                <span className="text-lg text-slate-300">{c.counter}</span>
              </li>
            ))}
            {older.length === 0 && <li className="rounded-2xl bg-slate-900 px-5 py-4 text-slate-500">–</li>}
          </ul>
        </aside>
      </section>

      {error && <p className="mx-8 rounded-lg bg-red-900 p-3 text-sm">{error}</p>}
      {sound && (
        <button className="fixed bottom-6 left-6 rounded-full bg-slate-800 px-4 py-2 text-sm text-slate-300" onClick={(e) => { e.stopPropagation(); unlockAudio(); }}>
          🔔 Ton an – Testton
        </button>
      )}
      {sound && (
        <button className="fixed bottom-6 left-48 rounded-full bg-slate-800 px-4 py-2 text-sm text-slate-300" onClick={(e) => { e.stopPropagation(); const v = !voice; setVoice(v); try { localStorage.setItem("voice", v ? "1" : "0"); } catch { /* ignorieren */ } if (v) speakCall("TM-7K4Q9X2M", "Schalter 1", 1, voiceName); }}>
          🗣️ Stimme: {voice ? "an" : "aus"}
        </button>
      )}
      {sound && voice && voiceList.length > 0 && (
        <select
          className="fixed bottom-6 left-[22rem] max-w-[16rem] rounded-full bg-slate-800 px-3 py-2 text-sm text-slate-300"
          value={voiceName}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => { setVoiceName(e.target.value); try { localStorage.setItem("voiceName", e.target.value); } catch { /* ignorieren */ } speakCall("TM-7K4Q9X2M", "Schalter 1", 1, e.target.value); }}
        >
          <option value="">Stimme: automatisch (beste)</option>
          {voiceList.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      )}
      {!sound && (
        <button className="fixed bottom-6 right-6 rounded-full bg-amber-400 px-6 py-3 font-semibold text-slate-900 shadow-lg" onClick={() => { setSound(unlockAudio()); unlockSpeech(); }}>
          🔔 Ton aktivieren (einmal tippen)
        </button>
      )}
      <style>{`
        @keyframes callpop { 0% { transform: scale(.92); box-shadow: 0 0 0 0 rgba(56,189,248,.9); } 60% { transform: scale(1.02); box-shadow: 0 0 0 40px rgba(56,189,248,0); } 100% { transform: scale(1); } }
        .call-pop { animation: callpop 1.2s ease-out; }
      `}</style>
    </main>
  );
}

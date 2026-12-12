"use client";
// Signalton als erzeugte WAV-Datei über ein <audio>-Element: funktioniert zuverlässiger als reines Web Audio
// (iPad/iPhone stummschalten Web Audio mit dem Stumm-Schalter, <audio> nicht). Ton erst nach einem Tippen erlaubt.
let audio: HTMLAudioElement | null = null;

function makeWavUrl(): string {
  const rate = 22050;
  const notes: [number, number][] = [[880, 0], [660, 0.35], [880, 1.0], [660, 1.35]]; // [Hz, Start s]
  const total = 2.0;
  const n = Math.floor(rate * total);
  const pcm = new Int16Array(n);
  for (const [f, at] of notes) {
    const len = Math.floor(rate * 0.6);
    for (let i = 0; i < len; i++) {
      const idx = Math.floor(at * rate) + i;
      if (idx >= n) break;
      const t = i / rate;
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 5);
      pcm[idx] += Math.round(Math.sin(2 * Math.PI * f * t) * env * 0.8 * 32767);
    }
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  pcm.forEach((s, i) => v.setInt16(44 + i * 2, s, true));
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** Im Klick-Handler aufrufen: schaltet den Ton frei und spielt gleich einen Testton. */
export function unlockAudio(): boolean {
  try {
    audio = audio ?? new Audio(makeWavUrl());
    audio.volume = 1;
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export function playChime(): void {
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => undefined);
}

/** Sprachansage (Browser-Stimme, Deutsch). Wird mit dem ersten Tippen freigeschaltet. */
export function unlockSpeech(): void {
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch { /* nicht unterstützt */ }
}

/** „TM-7K4Q9X2M“ → „T M, 7, K, 4, Q, 9, X, 2, M“, damit jedes Zeichen einzeln gesprochen wird. */
export function spellId(id: string): string {
  return id.replace(/^TM-/, "TM").split("").join(", ");
}

export function speakCall(number: string, counter: string, times = 2): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("de"));
    const text = `Termin ${spellId(number)}${counter ? `, bitte zu ${counter}` : ""}.`;
    for (let i = 0; i < times; i++) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE";
      if (voice) u.voice = voice;
      u.rate = 0.85;
      synth.speak(u);
    }
  } catch { /* nicht unterstützt */ }
}

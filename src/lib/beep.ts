"use client";
// Signalton per Web Audio (keine Datei nötig). Browser erlauben Ton erst nach einem Klick/Tippen.
let ctx: AudioContext | null = null;

export function unlockAudio(): boolean {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = ctx ?? new AC();
    void ctx.resume();
    return ctx.state !== "closed";
  } catch {
    return false;
  }
}

/** Zweitöniger „Ding-Dong“, zweimal. */
export function playChime(): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02;
  const notes: [number, number][] = [[880, 0], [660, 0.32], [880, 0.9], [660, 1.22]];
  for (const [freq, at] of notes) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.55);
    o.connect(g).connect(ctx.destination);
    o.start(t0 + at);
    o.stop(t0 + at + 0.6);
  }
}

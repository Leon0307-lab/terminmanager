
// Ohne verwechselbare Zeichen (0/O, 1/I/L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomString(length: number, alphabet = ALPHABET): string {
  // Rejection Sampling, damit keine Verzerrung entsteht
  const max = 256 - (256 % alphabet.length);
  let out = "";
  while (out.length < length) {
    const buf = new Uint8Array(length * 2);
    globalThis.crypto.getRandomValues(buf); // Web Crypto: läuft in Node 20+ und im Browser
    for (const b of buf) {
      if (b >= max) continue;
      out += alphabet[b % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

/** Eindeutige, nicht erratbare Termin-ID, z. B. TM-7K4Q9X2M (Zeichenraum 31^8 ≈ 8,5·10^11). */
export function newAppointmentId(): string {
  return `TM-${randomString(8)}`;
}

export const APPOINTMENT_ID_RE = /^TM-[A-HJKMNP-Z2-9]{8}$/;

export function isAppointmentId(s: string): boolean {
  return APPOINTMENT_ID_RE.test(s);
}

/** Geheimer Token für Absage-/Ansichtslink (Teil des QR-Codes). */
export function newToken(length = 24): string {
  return randomString(length, ALPHABET + "abcdefghjkmnpqrstuvwxyz");
}

/** Kurzer, nicht erratbarer Code für den persönlichen Buchungs-QR-Code. */
export function newSlug(): string {
  return randomString(10, "abcdefghjkmnpqrstuvwxyz23456789");
}

export function normalizeAppointmentId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Baut aus dem eingefügten Schlüssel wieder ein gültiges PEM: Anführungszeichen, wörtliche \\n, echte Zeilenumbrüche,
 * Leerzeichen und Kommas werden egal. Nur der Base64-Teil zwischen BEGIN und END zählt, er wird neu umbrochen.
 */
export function normalizePrivateKey(raw: string): string {
  const m = raw.match(/-----BEGIN ((?:RSA )?PRIVATE KEY)-----([\s\S]*?)-----END (?:(?:RSA )?PRIVATE KEY)-----/);
  if (!m) throw new Error("Private Key ohne BEGIN/END-Zeilen (falscher Wert eingefügt?)");
  const body = m[2].replace(/\\n/g, "").replace(/\\r/g, "").replace(/[^A-Za-z0-9+/=]/g, "");
  if (body.length < 400) throw new Error(`Private Key ist zu kurz (${body.length} Zeichen) – wurde er abgeschnitten?`);
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${m[1]}-----\n${lines.join("\n")}\n-----END ${m[1]}-----\n`;
}


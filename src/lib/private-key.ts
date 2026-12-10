/**
 * Baut aus dem eingefügten Schlüssel wieder ein gültiges PEM: Anführungszeichen, wörtliche \\n, echte Zeilenumbrüche,
 * Leerzeichen und Kommas werden egal. Nur der Base64-Teil zwischen BEGIN und END zählt, er wird neu umbrochen.
 */
export function normalizePrivateKey(raw: string): string {
  const clean = (t: string) => t.replace(/\\n/g, "").replace(/\\r/g, "").replace(/[^A-Za-z0-9+/=]/g, "");
  const m = raw.match(/-----BEGIN ((?:RSA )?PRIVATE KEY)-----([\s\S]*?)-----END (?:(?:RSA )?PRIVATE KEY)-----/);
  let type = "PRIVATE KEY";
  let body: string;
  if (m) {
    type = m[1];
    body = clean(m[2]);
  } else {
    // Nur der Base64-Teil ohne BEGIN/END eingefügt: PKCS#8-Schlüssel beginnen mit "MII"
    body = clean(raw);
    if (!body.startsWith("MII") || body.length < 1000) {
      // Keine Teile des Schlüssels in der Meldung, nur Länge und Anfang des Typs
      throw new Error(`Wert ist kein Private Key (Länge ${raw.trim().length}, ohne BEGIN/END). Aus der JSON-Datei den ganzen Wert von "private_key" kopieren.`);
    }
  }
  if (body.length < 400) throw new Error(`Private Key ist zu kurz (${body.length} Zeichen) – wurde er abgeschnitten?`);
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${type}-----\n${lines.join("\n")}\n-----END ${type}-----\n`;
}

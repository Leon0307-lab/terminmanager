"use client";

/** Verständliche Fehlermeldung aus beliebigen Fehlern (Firestore, Netzwerk, eigene). */
export function errMsg(e: unknown): string {
  const code = (e as { code?: string } | null)?.code ?? "";
  if (code === "permission-denied" || code === "auth/unauthorized-domain") {
    return code === "permission-denied"
      ? "Zugriff verweigert (Firestore-Regeln). Ist die Regel-Datei veröffentlicht und die Anmeldung verifiziert?"
      : "Diese Domain ist in Firebase nicht als autorisierte Domain eingetragen.";
  }
  if (code === "unavailable") return "Keine Verbindung zur Datenbank. Bitte Internetverbindung prüfen.";
  if (code === "failed-precondition" && /index/i.test((e as Error).message)) return "Für diese Abfrage fehlt ein Firestore-Index (siehe Browser-Konsole).";
  if (e instanceof Error) return e.message;
  return "Unbekannter Fehler.";
}

/** Pfad zu Dateien aus /public (berücksichtigt den Unterordner auf GitHub Pages). */
export function asset(path: string): string {
  return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${path}`;
}

/** Interner Link-Pfad für window/location (inkl. Unterordner). */
export const withBase = asset;

/**
 * Erzeugt ein PDF im Browser und öffnet es in einem neuen Tab.
 * Das Fenster wird sofort geöffnet (sonst blockieren Browser das Pop-up), der Inhalt folgt danach.
 */
export async function openPdf(make: () => Promise<Uint8Array>, filename = "dokument.pdf"): Promise<void> {
  const win = window.open("", "_blank");
  try {
    const bytes = await make();
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    if (win) win.location.href = url;
    else downloadBlob(blob, filename);
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadText(text: string, filename: string, mime: string): void {
  downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), filename);
}

"use client";
import { fbAuth } from "./firebase-client";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "Anfrage fehlgeschlagen.", res.status, (data as { code?: string }).code ?? "ERROR");
  return data as T;
}

/** Aufruf der öffentlichen API (ohne Anmeldung). */
export async function publicApi<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  return parse<T>(res);
}

async function authHeader(): Promise<Record<string, string>> {
  const user = fbAuth().currentUser;
  if (!user) throw new ApiError("Nicht angemeldet.", 401, "UNAUTHENTICATED");
  return { Authorization: `Bearer ${await user.getIdToken()}` };
}

/** Aufruf der Admin-API mit Firebase-ID-Token. */
export async function adminApi<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    headers: { ...(await authHeader()), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  return parse<T>(res);
}

/** Lädt eine geschützte Datei (PDF/JSON) und öffnet bzw. speichert sie. */
export async function adminFile(path: string, opts: { filename?: string; download?: boolean } = {}): Promise<void> {
  // Fenster sofort öffnen, damit Popup-Blocker nicht greifen
  const win = opts.download ? null : window.open("", "_blank");
  try {
    const res = await fetch(path, { headers: await authHeader(), cache: "no-store" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new ApiError((data as { error?: string }).error ?? "Datei konnte nicht erstellt werden.", res.status, "FILE");
    }
    const url = URL.createObjectURL(await res.blob());
    if (win) {
      win.location.href = url;
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = opts.filename ?? "datei";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : "Unbekannter Fehler.");

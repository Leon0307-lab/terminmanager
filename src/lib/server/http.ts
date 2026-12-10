import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = "ERROR",
  ) {
    super(message);
  }
}

export const conflict = (msg = "Dieser Zeitraum ist bereits belegt.") => new HttpError(409, msg, "CONFLICT");
export const notFound = (msg = "Nicht gefunden.") => new HttpError(404, msg, "NOT_FOUND");
export const badRequest = (msg: string) => new HttpError(400, msg, "BAD_REQUEST");

export function json(data: unknown, init?: number | ResponseInit): NextResponse {
  const res = NextResponse.json(data, typeof init === "number" ? { status: init } : init);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Einheitliche Fehlerbehandlung für Route-Handler. */
export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
    if (e instanceof ZodError) {
      const msg = e.issues.map((i) => `${i.path.join(".") || "Eingabe"}: ${i.message}`).join("; ");
      return json({ error: msg, code: "VALIDATION" }, 400);
    }
    console.error("Unerwarteter Fehler:", e);
    return json({ error: "Interner Fehler. Bitte später erneut versuchen.", code: "INTERNAL" }, 500);
  }
}

// Einfache Begrenzung pro Instanz (Best Effort; ergänzt Honeypot und Validierung).
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number): void {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, "Zu viele Anfragen. Bitte kurz warten.", "RATE_LIMIT");
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

export function pdfResponse(bytes: Uint8Array, filename: string, inline = true): Response {
  const body = new Uint8Array(bytes).buffer as ArrayBuffer;
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename.replace(/[^\w.\-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

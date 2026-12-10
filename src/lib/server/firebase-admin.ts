import "server-only";
import { App, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { HttpError } from "./http";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt (siehe .env.example).`);
  return v;
}

/** Entfernt typische Kopierfehler: umschließende Anführungszeichen, echte statt \\n-Zeilenumbrüche, Leerraum. */
export function normalizePrivateKey(raw: string): string {
  let k = raw.trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) k = k.slice(1, -1);
  return k.replace(/\\n/g, "\n").replace(/\r/g, "").trim() + "\n";
}

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  try {
    return initializeApp({
      credential: cert({
        projectId: required("FIREBASE_ADMIN_PROJECT_ID"),
        clientEmail: required("FIREBASE_ADMIN_CLIENT_EMAIL"),
        privateKey: normalizePrivateKey(required("FIREBASE_ADMIN_PRIVATE_KEY")),
      }),
    });
  } catch (e) {
    // Meldung enthält nie den Schlüssel selbst
    const reason = e instanceof Error ? e.message.split("\n")[0].slice(0, 160) : "unbekannt";
    console.error("Firebase-Admin-Konfiguration fehlerhaft:", reason);
    throw new HttpError(500, `Server-Konfiguration fehlerhaft (FIREBASE_ADMIN_* bei Vercel prüfen): ${reason}`, "CONFIG");
  }
}

export const adminDb = () => getFirestore(app());
export const adminAuth = () => getAuth(app());

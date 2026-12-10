import "server-only";
import { adminAuth } from "./firebase-admin";
import { HttpError } from "./http";

export interface AdminUser {
  uid: string;
  email: string | null;
}

/** Prüft das Firebase-ID-Token und den Custom Claim admin=true (siehe scripts/set-admin.mjs). */
export async function requireAdmin(req: Request): Promise<AdminUser> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new HttpError(401, "Nicht angemeldet.", "UNAUTHENTICATED");
  const auth = adminAuth(); // Konfigurationsfehler hier sichtbar machen, nicht als "abgelaufen" tarnen
  let decoded;
  try {
    decoded = await auth.verifyIdToken(token);
  } catch {
    throw new HttpError(401, "Anmeldung abgelaufen. Bitte neu anmelden.", "UNAUTHENTICATED");
  }
  if (decoded.admin !== true) throw new HttpError(403, "Keine Berechtigung.", "FORBIDDEN");
  return { uid: decoded.uid, email: decoded.email ?? null };
}

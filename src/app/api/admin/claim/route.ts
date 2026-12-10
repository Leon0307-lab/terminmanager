import { NextRequest } from "next/server";
import { adminAuth } from "@/lib/server/firebase-admin";
import { writeAudit } from "@/lib/server/audit";
import { tokenMatches } from "@/lib/server/booking";
import { HttpError, clientIp, guard, json, rateLimit } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * Einmalige Admin-Freischaltung ohne Node.js.
 * Voraussetzungen: Umgebungsvariable ADMIN_SETUP_SECRET ist gesetzt, der Aufrufer ist angemeldet,
 * kennt das Geheimwort und es existiert noch KEIN Administrator. Danach ist der Weg dauerhaft gesperrt.
 */
export async function POST(req: NextRequest) {
  return guard(async () => {
    rateLimit(`claim:${clientIp(req)}`, 5, 15 * 60_000);
    const secret = process.env.ADMIN_SETUP_SECRET;
    if (!secret || secret.length < 12) throw new HttpError(404, "Nicht verfügbar.", "DISABLED");

    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    if (!token) throw new HttpError(401, "Nicht angemeldet.", "UNAUTHENTICATED");
    const auth = adminAuth(); // Konfigurationsfehler hier sichtbar machen
    let decoded;
    try {
      decoded = await auth.verifyIdToken(token);
    } catch {
      throw new HttpError(401, "Anmeldung abgelaufen. Bitte neu anmelden.", "UNAUTHENTICATED");
    }

    const body = (await req.json().catch(() => ({}))) as { secret?: unknown };
    if (typeof body.secret !== "string" || !tokenMatches(secret, body.secret)) {
      throw new HttpError(403, "Geheimwort ist falsch.", "FORBIDDEN");
    }

    // Nur solange noch kein Administrator existiert
    let page = await adminAuth().listUsers(1000);
    for (;;) {
      if (page.users.some((u) => u.customClaims?.admin === true)) {
        throw new HttpError(409, "Es gibt bereits einen Administrator. Diese Freischaltung ist gesperrt.", "ALREADY_SETUP");
      }
      if (!page.pageToken) break;
      page = await adminAuth().listUsers(1000, page.pageToken);
    }

    await adminAuth().setCustomUserClaims(decoded.uid, { admin: true });
    await writeAudit(decoded.email ?? decoded.uid, "admin.freigeschaltet", "user", decoded.uid, {});
    return json({ ok: true });
  });
}

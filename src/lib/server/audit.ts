import "server-only";
import { adminDb } from "./firebase-admin";

export async function writeAudit(
  actor: string,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown> = {},
): Promise<void> {
  try {
    await adminDb().collection("auditLog").add({ ts: Date.now(), actor, action, entity, entityId, details });
  } catch (e) {
    console.error("Änderungsprotokoll fehlgeschlagen", e);
  }
}

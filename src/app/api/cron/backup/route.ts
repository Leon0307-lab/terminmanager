import { NextRequest } from "next/server";
import { tokenMatches } from "@/lib/server/booking";
import { storeBackup } from "@/lib/server/backup";
import { HttpError, guard, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Wird täglich von Vercel Cron aufgerufen (vercel.json). Vercel sendet "Authorization: Bearer <CRON_SECRET>". */
export async function GET(req: NextRequest) {
  return guard(async () => {
    const secret = process.env.CRON_SECRET;
    const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    if (!secret || !tokenMatches(secret, given)) throw new HttpError(401, "Nicht autorisiert.", "UNAUTHORIZED");
    return json({ ok: true, ...(await storeBackup()) });
  });
}

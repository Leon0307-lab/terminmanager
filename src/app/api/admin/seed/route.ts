import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { guard, json } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return guard(async () => {
    const admin = await requireAdmin(req);
    return json(await ensureSeed(admin.uid));
  });
}

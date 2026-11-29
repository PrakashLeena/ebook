import { timingSafeEqual } from "node:crypto";

import { serverEnv } from "@/lib/env";
import { expirePendingOrders } from "@/lib/payments/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Constant-time compare. */
function authorized(request: Request): boolean {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return false; // not configured → nobody may run it
  const given = request.headers.get("authorization") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** GET /api/cron/expire-orders (daily, vercel.json): persist CANCELLED for PENDING orders past expiresAt.
 * Correctness does not depend on it — reads use effectiveStatus(). */
export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const result = await expirePendingOrders();
  return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
}

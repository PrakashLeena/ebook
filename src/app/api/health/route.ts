import { connectDb } from "@/lib/db/connect";
import { getAuthMongo, invalidateAuthMongo } from "@/lib/db/auth-client";
import { isClosedClientError } from "@/lib/db/client-cache";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } as const;
type Status = "ok" | "error";

const PING_TIMEOUT_MS = 5_000;

async function check(ping: () => Promise<unknown>): Promise<Status> {
  try {
    await Promise.race([ping(), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), PING_TIMEOUT_MS))]);
    return "ok";
  } catch {
    return "error";
  }
}

/**
 * GET /api/health — { db, auth }: pings the Mongoose connection and Better Auth's MongoClient.
 * No secrets or error details. 200 when both are ok, else 503.
 */
export async function GET(request: Request) {
  // Rate limits live in the database: if it is down, still answer (with db: "error").
  const limited = await rateLimit("health", hashIp(clientIp(request.headers))).catch(() => ({ ok: true }) as const);
  if (!limited.ok) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429, headers: { ...HEADERS, "Retry-After": String(limited.retryAfter) } });
  }

  const [db, auth] = await Promise.all([
    check(async () => {
      const mongoose = await connectDb();
      await mongoose.connection.db!.admin().ping(); // connectDb resolved → db is set
    }),
    check(async () => {
      const { client, db } = await getAuthMongo();
      try {
        await db.command({ ping: 1 });
      } catch (error) {
        if (isClosedClientError(error)) invalidateAuthMongo(client);
        throw error;
      }
    }),
  ]);
  return Response.json({ db, auth }, { status: db === "ok" && auth === "ok" ? 200 : 503, headers: HEADERS });
}

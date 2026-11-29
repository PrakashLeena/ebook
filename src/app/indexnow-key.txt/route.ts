import { serverEnv } from "@/lib/env";

/**
 * IndexNow key file (docs/09 §B8). Served from the INDEXNOW_KEY env var instead of a file in
 * /public so the key lives in one place; every ping passes this URL as `keyLocation`.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const key = serverEnv().INDEXNOW_KEY;
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

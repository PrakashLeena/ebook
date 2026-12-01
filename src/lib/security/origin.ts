import { publicEnv } from "@/lib/env.public";

/**
 * CSRF defence for state-changing routes (docs/06-security.md §4): the Origin header must be our
 * site — NEXT_PUBLIC_SITE_URL or AUTH_URL (both from env; e.g. a cloudflared tunnel in dev).
 * Not used on /api/payhere/notify (server-to-server) or /api/auth/* (Better Auth checks).
 * In development, any http://localhost / 127.0.0.1 port is also accepted.
 */
export function isAllowedOrigin(origin: string | null, siteUrls: string | string[], dev: boolean): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const allowed = [siteUrls].flat().flatMap((u) => {
    try {
      return [new URL(u).origin];
    } catch {
      return [];
    }
  });
  if (allowed.includes(parsed.origin)) return true;
  return dev && parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
}

/** Returns a 403 Response when the request is cross-site, else null. */
export function rejectCrossSite(request: Request): Response | null {
  const ok = isAllowedOrigin(
    request.headers.get("origin"),
    [publicEnv.NEXT_PUBLIC_SITE_URL, process.env.AUTH_URL].filter((u): u is string => Boolean(u)),
    process.env.NODE_ENV !== "production",
  );
  return ok ? null : Response.json({ error: "Forbidden" }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

/**
 * Allow native clients with a non-ambient bearer credential to omit Origin. The route must still
 * validate that token with Better Auth before performing any operation.
 */
export function rejectCrossSiteOrBearer(request: Request): Response | null {
  const authorization = request.headers.get("authorization") ?? "";
  if (/^Bearer\s+\S+$/i.test(authorization)) return null;
  return rejectCrossSite(request);
}

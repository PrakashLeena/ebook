/**
 * The origins this deployment answers on, derived ONLY from env (never hard-coded):
 * NEXT_PUBLIC_SITE_URL and AUTH_URL (e.g. a cloudflared tunnel during PayHere testing),
 * plus http://localhost:3000 / 127.0.0.1:3000 in development.
 * Plain module (no server-only) so next.config.mjs-equivalent logic and tests can share it.
 */
export function configuredOrigins(
  env: { NEXT_PUBLIC_SITE_URL?: string; AUTH_URL?: string; AUTH_MOBILE_ORIGIN?: string },
  dev: boolean,
): string[] {
  const out = new Set<string>();
  for (const raw of [env.NEXT_PUBLIC_SITE_URL, env.AUTH_URL]) {
    if (!raw) continue;
    try {
      out.add(new URL(raw).origin);
    } catch {
      /* invalid URLs are rejected by env validation */
    }
  }
  if (env.AUTH_MOBILE_ORIGIN) out.add(env.AUTH_MOBILE_ORIGIN);
  if (dev) {
    out.add("http://localhost:3000");
    out.add("http://127.0.0.1:3000");
    out.add("exp://");
    out.add("exp://**");
  }
  return [...out];
}

/** Hostnames from those origins that are not localhost (for Next's allowedDevOrigins). */
export function externalDevHosts(origins: string[]): string[] {
  return origins
    .map((origin) => new URL(origin).hostname)
    .filter((host) => host && !host.includes("*") && host !== "localhost" && host !== "127.0.0.1");
}

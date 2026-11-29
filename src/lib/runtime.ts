/** Small runtime flags shared by server modules (safe to import anywhere). */

export const isProduction = () => process.env.NODE_ENV === "production";

/** True while `next build` is prerendering (not when the built app is serving requests). */
export const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

const isLocalSiteUrl = () => {
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").hostname;
    return host === "localhost" || host === "127.0.0.1";
  } catch {
    return false;
  }
};

/**
 * Dev fallbacks (Turnstile test keys, in-memory rate limiter, console email) are allowed in
 * development, and in a local production build only when explicitly requested with
 * LOCAL_PROD_TEST=1 AND the site URL is localhost — so they can never activate on the real site.
 */
export const allowDevFallbacks = () => !isProduction() || (process.env.LOCAL_PROD_TEST === "1" && isLocalSiteUrl());

const warned = new Set<string>();

/** console.warn once per key per process (dev fallbacks announce themselves exactly once). */
export function warnOnce(key: string, message: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`⚠️  ${message}`);
}

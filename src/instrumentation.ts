/**
 * Runs once when a Next.js server starts (not during `next build`).
 * Production must fail fast if a required secret/service is missing (docs/06-security.md §8).
 * Exception: a local production build started with LOCAL_PROD_TEST=1 on a localhost site URL
 * (see allowDevFallbacks) — used to test ISR/caching locally; never active on the real site.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { allowDevFallbacks } = await import("@/lib/runtime");
  if (allowDevFallbacks()) {
    console.warn("⚠️  LOCAL_PROD_TEST=1 on localhost: production build running with development fallbacks.");
    return;
  }
  const { assertProductionEnv } = await import("@/lib/env");
  assertProductionEnv();
}

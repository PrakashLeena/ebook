/**
 * Cloudflare's official always-pass test keys (https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
 * Used only in development when real keys are not configured. Client-safe (no secrets of ours).
 */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

export const TURNSTILE_ACTIONS = ["login", "checkout", "contact", "package", "resend"] as const;
export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[number];

/** Site key for the widget: the configured one, or the test key in development. */
export function turnstileSiteKey(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? undefined : TURNSTILE_TEST_SITE_KEY;
}

/** Header the client sends the widget token in (Better Auth endpoints take JSON bodies we don't own). */
export const TURNSTILE_HEADER = "x-turnstile-token";

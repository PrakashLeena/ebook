import "server-only";

import { publicEnv, serverEnv } from "@/lib/env";
import { allowDevFallbacks, warnOnce } from "@/lib/runtime";

import { TURNSTILE_TEST_SECRET_KEY, type TurnstileAction } from "./turnstile-keys";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: true } | { ok: false; reason: string };

type SiteverifyResponse = {
  success: boolean;
  hostname?: string;
  action?: string;
  "error-codes"?: string[];
};

function secretKey(): string {
  const secret = serverEnv().TURNSTILE_SECRET_KEY;
  if (secret) return secret;
  if (!allowDevFallbacks()) throw new Error("TURNSTILE_SECRET_KEY is required in production");
  warnOnce("turnstile", "Turnstile keys not configured — using Cloudflare's always-pass test keys (development only).");
  return TURNSTILE_TEST_SECRET_KEY;
}

/**
 * Server-side Turnstile check (docs/06-security.md §6): success + hostname + action.
 * Tokens are single-use, so call this once per request. With the always-pass test secret,
 * Cloudflare returns a dummy hostname/action, so those two checks are skipped in that case only.
 */
export async function verifyTurnstile(
  input: { token: unknown; action: TurnstileAction; ip?: string },
  deps: { fetch?: typeof fetch; secret?: string; expectedHostname?: string } = {},
): Promise<TurnstileResult> {
  const { token, action, ip } = input;
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) {
    return { ok: false, reason: "missing-token" };
  }

  const secret = deps.secret ?? secretKey();
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  let data: SiteverifyResponse;
  try {
    const res = await (deps.fetch ?? fetch)(SITEVERIFY_URL, { method: "POST", body, cache: "no-store" });
    data = (await res.json()) as SiteverifyResponse;
  } catch {
    return { ok: false, reason: "siteverify-unreachable" };
  }

  if (!data.success) return { ok: false, reason: (data["error-codes"] ?? ["failed"]).join(",") };
  if (secret === TURNSTILE_TEST_SECRET_KEY) return { ok: true };

  const expectedHostname = deps.expectedHostname ?? new URL(publicEnv.NEXT_PUBLIC_SITE_URL).hostname;
  if (data.hostname !== expectedHostname) return { ok: false, reason: "hostname-mismatch" };
  if (data.action !== action) return { ok: false, reason: "action-mismatch" };
  return { ok: true };
}

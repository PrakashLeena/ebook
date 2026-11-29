import { createHash } from "node:crypto";

import type { RateLimitName, RateLimitResult } from "@/lib/security/ratelimit";
import type { TurnstileResult } from "@/lib/security/turnstile";

/**
 * Only emails in ADMIN_EMAILS may log in (public users never log in). Pure helpers so the
 * rules are unit-tested (tests/admin-login.test.ts); wired into Better Auth in ./auth.ts.
 */

export const normalizeEmail = (email: unknown) => String(email ?? "").trim().toLowerCase();

export function isAdminEmail(email: unknown, adminEmails: readonly string[]): boolean {
  const value = normalizeEmail(email);
  return value.length > 0 && adminEmails.includes(value);
}

/** Short, non-reversible key for rate-limit ids (never store raw emails as ids). */
export const emailKey = (email: unknown) => createHash("sha256").update(normalizeEmail(email)).digest("hex").slice(0, 32);

/** What Better Auth's send-verification-otp returns on success — non-admins get exactly this too. */
export const GENERIC_OTP_RESPONSE = { success: true } as const;

export type OtpSendDecision =
  | { kind: "send" } // admin email → let Better Auth create + email the OTP
  | { kind: "skip" } // not an admin → answer GENERIC_OTP_RESPONSE, no OTP is created or sent
  | { kind: "reject"; status: 403; code: "TURNSTILE_FAILED" }
  | { kind: "reject"; status: 429; code: "RATE_LIMITED"; retryAfter: number };

export type OtpSendDeps = {
  verifyTurnstile: (token: string | null) => Promise<TurnstileResult>;
  rateLimit: (name: RateLimitName, id: string) => Promise<RateLimitResult>;
  adminEmails: readonly string[];
};

/**
 * Order matters: Turnstile → rate limits (per IP, per email+IP) → allow-list. The allow-list
 * runs LAST so admins and non-admins get identical responses for the first two checks and the
 * same 200 body for the last one — the endpoint never reveals whether an email is an admin.
 */
export async function decideOtpSend(
  input: { email: unknown; ipHash: string; turnstileToken: string | null },
  deps: OtpSendDeps,
): Promise<OtpSendDecision> {
  const human = await deps.verifyTurnstile(input.turnstileToken);
  if (!human.ok) return { kind: "reject", status: 403, code: "TURNSTILE_FAILED" };

  for (const [name, id] of [
    ["otpSendIp", input.ipHash],
    ["otpSend", `${emailKey(input.email)}:${input.ipHash}`],
  ] as const) {
    const limited = await deps.rateLimit(name, id);
    if (!limited.ok) return { kind: "reject", status: 429, code: "RATE_LIMITED", retryAfter: limited.retryAfter };
  }

  return isAdminEmail(input.email, deps.adminEmails) ? { kind: "send" } : { kind: "skip" };
}

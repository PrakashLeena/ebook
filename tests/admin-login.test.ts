import { describe, expect, it, vi } from "vitest";

import { decideOtpSend, GENERIC_OTP_RESPONSE, isAdminEmail, type OtpSendDeps } from "@/lib/auth/admin-gate";

/**
 * Only ADMIN_EMAILS may log in. A non-admin email must be rejected BEFORE an OTP is created or
 * sent, but with the same response an admin gets — and only after Turnstile and the rate limits.
 */

const ADMINS = ["info@annek.tech", "ops@example.lk"];

function deps() {
  return {
    verifyTurnstile: vi.fn<OtpSendDeps["verifyTurnstile"]>(async () => ({ ok: true })),
    rateLimit: vi.fn<OtpSendDeps["rateLimit"]>(async () => ({ ok: true })),
    adminEmails: ADMINS,
  };
}

const input = (email: string) => ({ email, ipHash: "iphash", turnstileToken: "t".repeat(20) });

describe("isAdminEmail", () => {
  it("matches the allow-list case- and space-insensitively", () => {
    expect(isAdminEmail("  Info@Annek.Tech ", ADMINS)).toBe(true);
    expect(isAdminEmail("someone@gmail.com", ADMINS)).toBe(false);
    expect(isAdminEmail("", ADMINS)).toBe(false);
    expect(isAdminEmail(undefined, ADMINS)).toBe(false);
    expect(isAdminEmail({ $ne: null }, ADMINS)).toBe(false);
    expect(isAdminEmail("info@annek.tech", [])).toBe(false); // empty ADMIN_EMAILS → nobody
  });
});

describe("decideOtpSend (admin OTP gate)", () => {
  it("sends for an admin email", async () => {
    expect(await decideOtpSend(input("ops@example.lk"), deps())).toEqual({ kind: "send" });
  });

  it("skips a non-admin email — no OTP is created or sent, the generic body is returned", async () => {
    const d = deps();
    expect(await decideOtpSend(input("parent@gmail.com"), d)).toEqual({ kind: "skip" });
    expect(GENERIC_OTP_RESPONSE).toEqual({ success: true }); // identical to Better Auth's real success body
  });

  it("runs Turnstile and both rate limits for non-admins too (same cost, same answers)", async () => {
    const d = deps();
    await decideOtpSend(input("parent@gmail.com"), d);
    expect(d.verifyTurnstile).toHaveBeenCalledTimes(1);
    expect(d.rateLimit.mock.calls.map((c) => c[0])).toEqual(["otpSendIp", "otpSend"]);
  });

  it("rejects a failed Turnstile before anything else, admin or not", async () => {
    for (const email of ["info@annek.tech", "parent@gmail.com"]) {
      const d = deps();
      d.verifyTurnstile.mockResolvedValue({ ok: false, reason: "x" });
      expect(await decideOtpSend(input(email), d)).toEqual({ kind: "reject", status: 403, code: "TURNSTILE_FAILED" });
      expect(d.rateLimit).not.toHaveBeenCalled();
    }
  });

  it("rate limits admins and non-admins identically", async () => {
    for (const email of ["info@annek.tech", "parent@gmail.com"]) {
      const d = deps();
      d.rateLimit.mockResolvedValue({ ok: false, retryAfter: 42 });
      expect(await decideOtpSend(input(email), d)).toEqual({ kind: "reject", status: 429, code: "RATE_LIMITED", retryAfter: 42 });
    }
  });

  it("keys the per-email limit by a hash, never the raw email", async () => {
    const d = deps();
    await decideOtpSend(input("parent@gmail.com"), d);
    const ids = d.rateLimit.mock.calls.map((c) => c[1]);
    expect(ids.join(" ")).not.toContain("gmail");
    expect(ids[1]).toMatch(/^[a-f0-9]{32}:iphash$/);
  });
});

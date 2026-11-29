import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

// Spy on timingSafeEqual to prove the token compare is constant-time (not ===).
const timingSafeEqualSpy = vi.hoisted(() => ({ fn: undefined as undefined | ((...a: unknown[]) => unknown) }));
vi.mock("node:crypto", async (orig) => {
  const real = await orig<typeof import("node:crypto")>();
  const spy = vi.fn(real.timingSafeEqual);
  timingSafeEqualSpy.fn = spy as unknown as (...a: unknown[]) => unknown;
  return { ...real, default: { ...real, timingSafeEqual: spy }, timingSafeEqual: spy };
});

const { decideDownloadAccess } = await import("@/lib/payments/access");
const {
  checkoutCookieMatches,
  encodeCheckoutCookie,
  hashSecret,
  newSecret,
  parseCheckoutCookie,
  sealToken,
  secretMatches,
  TOKEN_RE,
  unsealToken,
} = await import("@/lib/payments/tokens");

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const ORDER = "EB-abcdefgh12345678";
const SERVER_SECRET = "s".repeat(40);

describe("download token", () => {
  it("is 32 random bytes (base64url, 43 chars) and stored only as its sha256", () => {
    const token = newSecret();
    expect(token).toMatch(TOKEN_RE);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(hashSecret(token)).toBe(sha256(token));
    expect(hashSecret(token)).not.toContain(token);
    expect(newSecret()).not.toBe(token);
  });

  it("matches only the right token, using a constant-time compare", () => {
    const token = newSecret();
    const stored = hashSecret(token);
    const spy = timingSafeEqualSpy.fn as ReturnType<typeof vi.fn>;
    spy.mockClear();
    expect(secretMatches(token, stored)).toBe(true);
    expect(secretMatches(newSecret(), stored)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(2);
    for (const [a, b] of spy.mock.calls as [Buffer, Buffer][]) expect([a.length, b.length]).toEqual([32, 32]);
  });

  it("rejects malformed tokens / hashes without comparing", () => {
    const stored = hashSecret(newSecret());
    for (const bad of [undefined, null, "", "short", "x".repeat(44), 42, { $ne: null }]) expect(secretMatches(bad, stored)).toBe(false);
    expect(secretMatches(newSecret(), undefined)).toBe(false);
    expect(secretMatches(newSecret(), "not-hex")).toBe(false);
  });
});

describe("decideDownloadAccess", () => {
  const token = newSecret();
  const paid = { status: "PAID" as const, downloadTokenHash: hashSecret(token) };
  const ent = { revoked: false, downloadsUsed: 2 };

  it("allows the right token on a PAID order with active access", () => {
    expect(decideDownloadAccess(paid, token, ent, 5)).toEqual({ ok: true, downloadsLeft: 3 });
  });

  it("403 for a wrong token", () => {
    expect(decideDownloadAccess(paid, newSecret(), ent, 5)).toEqual({ ok: false, status: 403, reason: "bad-token" });
  });

  it("403 for a missing token or an order that never got one", () => {
    expect(decideDownloadAccess(paid, undefined, ent, 5)).toMatchObject({ ok: false, status: 403 });
    expect(decideDownloadAccess({ status: "PAID" }, token, ent, 5)).toMatchObject({ ok: false, status: 403, reason: "bad-token" });
  });

  it("403 for refunded / charged-back / unpaid orders, even with the right token", () => {
    for (const status of ["REFUNDED", "CHARGEDBACK", "PENDING", "CANCELLED", "FAILED"] as const) {
      expect(decideDownloadAccess({ ...paid, status }, token, ent, 5)).toEqual({ ok: false, status: 403, reason: "not-paid" });
    }
  });

  it("403 for a revoked entitlement (or none)", () => {
    expect(decideDownloadAccess(paid, token, { ...ent, revoked: true }, 5)).toEqual({ ok: false, status: 403, reason: "revoked" });
    expect(decideDownloadAccess(paid, token, null, 5)).toEqual({ ok: false, status: 403, reason: "revoked" });
  });

  it("403 for an unknown order (same answer — existence is not revealed)", () => {
    expect(decideDownloadAccess(null, token, null, 5)).toMatchObject({ ok: false, status: 403 });
  });

  it("reports 0 left at the cap (the download route then answers 429)", () => {
    expect(decideDownloadAccess(paid, token, { revoked: false, downloadsUsed: 5 }, 5)).toEqual({ ok: true, downloadsLeft: 0 });
  });
});

describe("checkout cookie (return page binding)", () => {
  const nonce = newSecret();
  const nonceHash = hashSecret(nonce);
  const cookie = encodeCheckoutCookie(ORDER, nonce);

  it("round-trips order id + nonce", () => {
    expect(parseCheckoutCookie(cookie)).toEqual({ orderId: ORDER, nonce });
    expect(parseCheckoutCookie("garbage")).toBeNull();
    expect(parseCheckoutCookie(undefined)).toBeNull();
  });

  it("only the browser that checked out sees the order", () => {
    expect(checkoutCookieMatches(cookie, ORDER, nonceHash)).toBe(true);
    expect(checkoutCookieMatches(undefined, ORDER, nonceHash)).toBe(false); // other device / shared URL
    expect(checkoutCookieMatches(encodeCheckoutCookie(ORDER, newSecret()), ORDER, nonceHash)).toBe(false); // forged nonce
    expect(checkoutCookieMatches(cookie, "EB-zzzzzzzzzzzzzzzz", nonceHash)).toBe(false); // cookie for another order
    expect(checkoutCookieMatches(cookie, ORDER, undefined)).toBe(false);
  });

  it("a cookie from another order can't unlock this one even with a matching nonce format", () => {
    const other = newSecret();
    expect(checkoutCookieMatches(encodeCheckoutCookie("EB-zzzzzzzzzzzzzzzz", other), ORDER, hashSecret(other))).toBe(false);
  });
});

describe("one-time return link (sealed token)", () => {
  it("round-trips with the server key and the same order id", () => {
    const token = newSecret();
    const sealed = sealToken(token, ORDER, SERVER_SECRET);
    expect(sealed).not.toContain(token);
    expect(unsealToken(sealed, ORDER, SERVER_SECRET)).toBe(token);
  });

  it("fails for another order, another key, or tampering", () => {
    const sealed = sealToken(newSecret(), ORDER, SERVER_SECRET);
    expect(unsealToken(sealed, "EB-zzzzzzzzzzzzzzzz", SERVER_SECRET)).toBeNull();
    expect(unsealToken(sealed, ORDER, "other-secret-xxxxxxxxxxxxxxxxxxxxxxxx")).toBeNull();
    const [iv, tag, data] = sealed.split(".");
    expect(unsealToken([iv, tag, `A${data.slice(1)}`].join("."), ORDER, SERVER_SECRET)).toBeNull();
    expect(unsealToken(undefined, ORDER, SERVER_SECRET)).toBeNull();
  });
});

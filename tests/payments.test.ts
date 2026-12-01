import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { decideNotify, evaluateNotify, isAuthentic, type NotifyChecks } from "@/lib/payhere/decide";
import { notifySchema } from "@/lib/payhere/verify";
import { configuredOrigins, externalDevHosts } from "@/lib/security/origins";
import { isAllowedOrigin } from "@/lib/security/origin";

const md5U = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
const MERCHANT = { merchantId: "1211149", secret: "sandbox-secret" };
const ORDER = { amountCents: 35_000, currency: "LKR" };

function payload(over: Partial<Record<string, string>> = {}) {
  const base = {
    merchant_id: MERCHANT.merchantId,
    order_id: "EB-abcdefgh12345678",
    payhere_amount: "350.00",
    payhere_currency: "LKR",
    status_code: "2",
    ...over,
  };
  const md5sig = md5U(base.merchant_id + base.order_id + base.payhere_amount + base.payhere_currency + base.status_code + md5U(MERCHANT.secret));
  return notifySchema.parse({ ...base, md5sig: over.md5sig ?? md5sig, payment_id: "320025", method: "VISA", status_message: "Successfully completed" });
}

const ALL_OK: NotifyChecks = { sigValid: true, merchantOk: true, amountOk: true, currencyOk: true, paid: true };

describe("evaluateNotify — the five checks", () => {
  it("all pass for a genuine paid notification", () => {
    expect(evaluateNotify(payload(), ORDER, MERCHANT)).toEqual(ALL_OK);
  });

  it("a tampered amount fails the signature (and the amount check if re-signed)", () => {
    const tampered = { ...payload(), payhere_amount: "3.50" };
    const c = evaluateNotify(tampered, ORDER, MERCHANT);
    expect(c.sigValid).toBe(false);
    expect(c.amountOk).toBe(false);
  });

  it("a correctly signed notification for the wrong amount still fails (amount from OUR DB)", () => {
    const c = evaluateNotify(payload({ payhere_amount: "3.50" }), ORDER, MERCHANT);
    expect(c.sigValid).toBe(true);
    expect(c.amountOk).toBe(false);
    expect(isAuthentic(c)).toBe(false);
  });

  it("wrong merchant, wrong currency, forged signature", () => {
    expect(evaluateNotify(payload({ merchant_id: "9999999" }), ORDER, MERCHANT).merchantOk).toBe(false);
    expect(evaluateNotify(payload({ payhere_currency: "USD" }), ORDER, MERCHANT).currencyOk).toBe(false);
    expect(evaluateNotify(payload({ md5sig: "0".repeat(32) }), ORDER, MERCHANT).sigValid).toBe(false);
  });
});

describe("decideNotify — status transitions", () => {
  it("pays a PENDING order only with all checks", () => {
    expect(decideNotify("PENDING", "2", ALL_OK)).toEqual({ action: "pay" });
    for (const k of ["sigValid", "merchantOk", "amountOk", "currencyOk"] as const) {
      expect(decideNotify("PENDING", "2", { ...ALL_OK, [k]: false }).action).toBe("none");
    }
  });

  it("is idempotent: a second PAID notification changes nothing", () => {
    expect(decideNotify("PAID", "2", ALL_OK)).toEqual({ action: "none", reason: "already paid" });
  });

  it("a late payment after expiry/cancel still pays (money was taken)", () => {
    expect(decideNotify("CANCELLED", "2", ALL_OK)).toEqual({ action: "pay" });
    expect(decideNotify("FAILED", "2", ALL_OK)).toEqual({ action: "pay" });
  });

  it("never re-opens refunded or charged-back orders", () => {
    expect(decideNotify("REFUNDED", "2", ALL_OK).action).toBe("none");
    expect(decideNotify("CHARGEDBACK", "2", ALL_OK).action).toBe("none");
  });

  it("maps 0 / -1 / -2 / -3", () => {
    const signed = { ...ALL_OK, paid: false };
    expect(decideNotify("PENDING", "0", signed).action).toBe("none");
    expect(decideNotify("PENDING", "-1", signed)).toEqual({ action: "set", status: "CANCELLED" });
    expect(decideNotify("PENDING", "-2", signed)).toEqual({ action: "set", status: "FAILED" });
    expect(decideNotify("PAID", "-3", signed)).toEqual({ action: "chargeback" });
    expect(decideNotify("PAID", "-1", signed).action).toBe("none"); // can't cancel a paid order
  });

  it("forged cancel / chargeback notifications are ignored", () => {
    const forged = { ...ALL_OK, sigValid: false, paid: false };
    expect(decideNotify("PENDING", "-1", forged).action).toBe("none");
    expect(decideNotify("PAID", "-3", forged).action).toBe("none");
  });
});

describe("origins from env (tunnel support)", () => {
  const tunnel = "https://quiet-river-1234.trycloudflare.com";

  it("trusts the site URL, AUTH_URL and localhost in dev", () => {
    expect(configuredOrigins({ NEXT_PUBLIC_SITE_URL: tunnel, AUTH_URL: tunnel }, true)).toEqual([
      tunnel,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "exp://",
      "exp://**",
    ]);
    expect(configuredOrigins({ NEXT_PUBLIC_SITE_URL: "https://example.lk" }, false)).toEqual(["https://example.lk"]);
  });

  it("exposes only non-localhost hosts for allowedDevOrigins", () => {
    expect(externalDevHosts(configuredOrigins({ NEXT_PUBLIC_SITE_URL: tunnel }, true))).toEqual(["quiet-river-1234.trycloudflare.com"]);
    expect(externalDevHosts(configuredOrigins({}, true))).toEqual([]);
  });

  it("the Origin check accepts the tunnel only when it is configured", () => {
    expect(isAllowedOrigin(tunnel, [tunnel], false)).toBe(true);
    expect(isAllowedOrigin(tunnel, ["https://example.lk"], false)).toBe(false);
    expect(isAllowedOrigin("https://other.trycloudflare.com", [tunnel], true)).toBe(false);
  });
});

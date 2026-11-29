import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { checkoutHash, formatAmount, md5Upper, timingSafeEqualHex } from "@/lib/payhere/hash";
import { maskCard, notifySchema, verifyNotify } from "@/lib/payhere/verify";

const MERCHANT = "1211149";
const SECRET = "MzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMw==";
const ORDER = "EB-abcdefgh12345678";

/** Independent reference implementation (straight from the PayHere docs formula). */
const ref = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

describe("formatAmount", () => {
  it.each([
    [100, "1.00"],
    [150000, "1500.00"],
    [35000, "350.00"],
    [1, "0.01"],
    [123456789, "1234567.89"],
  ])("%i cents → %s", (cents, expected) => expect(formatAmount(cents)).toBe(expected));

  it("rejects non-integer or negative cents", () => {
    expect(() => formatAmount(10.5)).toThrow();
    expect(() => formatAmount(-1)).toThrow();
  });
});

describe("checkoutHash", () => {
  it("matches the documented formula and is uppercase", () => {
    const expected = ref(MERCHANT + ORDER + "350.00" + "LKR" + ref(SECRET));
    const h = checkoutHash(MERCHANT, ORDER, 35000, "LKR", SECRET);
    expect(h).toBe(expected);
    expect(h).toMatch(/^[0-9A-F]{32}$/);
  });

  it("known vector", () => {
    // md5U("MzQ1...") and the final digest computed once and pinned, so any change in
    // concatenation order or formatting breaks this test.
    expect(md5Upper("secret")).toBe("5EBE2294ECD0E0F08EAB7690D2A6EE69");
    expect(checkoutHash("1211149", "EB-0000000000000001", 100, "LKR", "secret")).toBe(
      ref("1211149" + "EB-0000000000000001" + "1.00" + "LKR" + "5EBE2294ECD0E0F08EAB7690D2A6EE69"),
    );
  });

  it("changes with any input", () => {
    const base = checkoutHash(MERCHANT, ORDER, 35000, "LKR", SECRET);
    expect(checkoutHash(MERCHANT, ORDER, 35001, "LKR", SECRET)).not.toBe(base);
    expect(checkoutHash(MERCHANT, `${ORDER}x`, 35000, "LKR", SECRET)).not.toBe(base);
    expect(checkoutHash(MERCHANT, ORDER, 35000, "USD", SECRET)).not.toBe(base);
    expect(checkoutHash(MERCHANT, ORDER, 35000, "LKR", `${SECRET}x`)).not.toBe(base);
  });
});

describe("verifyNotify", () => {
  const signed = (fields: { amount: string; currency: string; status: string; merchant?: string; order?: string }) => {
    const p = {
      merchant_id: fields.merchant ?? MERCHANT,
      order_id: fields.order ?? ORDER,
      payhere_amount: fields.amount,
      payhere_currency: fields.currency,
      status_code: fields.status,
    };
    return { ...p, md5sig: ref(p.merchant_id + p.order_id + p.payhere_amount + p.payhere_currency + p.status_code + ref(SECRET)) };
  };

  it("accepts a correctly signed payload (any hex case)", () => {
    const p = signed({ amount: "350.00", currency: "LKR", status: "2" });
    expect(verifyNotify(p, SECRET)).toBe(true);
    expect(verifyNotify({ ...p, md5sig: p.md5sig.toLowerCase() }, SECRET)).toBe(true);
  });

  it("fails when the amount is tampered", () => {
    const p = signed({ amount: "350.00", currency: "LKR", status: "2" });
    expect(verifyNotify({ ...p, payhere_amount: "3.50" }, SECRET)).toBe(false);
  });

  it("fails when the status is tampered", () => {
    const p = signed({ amount: "350.00", currency: "LKR", status: "-2" });
    expect(verifyNotify({ ...p, status_code: "2" }, SECRET)).toBe(false);
  });

  it("fails with the wrong secret, merchant, order or currency", () => {
    const p = signed({ amount: "350.00", currency: "LKR", status: "2" });
    expect(verifyNotify(p, "other-secret")).toBe(false);
    expect(verifyNotify({ ...p, merchant_id: "9999999" }, SECRET)).toBe(false);
    expect(verifyNotify({ ...p, order_id: "EB-zzzzzzzzzzzzzzzz" }, SECRET)).toBe(false);
    expect(verifyNotify({ ...p, payhere_currency: "USD" }, SECRET)).toBe(false);
  });
});

describe("helpers", () => {
  it("timingSafeEqualHex", () => {
    expect(timingSafeEqualHex("ABCD", "abcd")).toBe(true);
    expect(timingSafeEqualHex("ABCD", "ABCE")).toBe(false);
    expect(timingSafeEqualHex("ABCD", "ABC")).toBe(false);
  });

  it("notify schema only accepts known status codes and well-formed amounts", () => {
    const base = { merchant_id: MERCHANT, order_id: ORDER, payhere_amount: "350.00", payhere_currency: "LKR", status_code: "2", md5sig: "A".repeat(32) };
    expect(notifySchema.safeParse(base).success).toBe(true);
    expect(notifySchema.safeParse({ ...base, status_code: "3" }).success).toBe(false);
    expect(notifySchema.safeParse({ ...base, payhere_amount: "350" }).success).toBe(false);
    expect(notifySchema.safeParse({ ...base, payhere_amount: "1,350.00" }).success).toBe(false);
    expect(notifySchema.safeParse({ ...base, md5sig: "nothex" }).success).toBe(false);
  });

  it("only ever keeps the last 4 card digits", () => {
    expect(maskCard("************1292")).toBe("****1292");
    expect(maskCard("4916217501611292")).toBe("****1292");
    expect(maskCard(undefined)).toBeUndefined();
  });
});

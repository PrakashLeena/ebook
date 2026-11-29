import { createHash, timingSafeEqual } from "node:crypto";

/**
 * PayHere hashing (docs/05-payments.md §2–3). Pure functions, unit-tested with known vectors.
 * Never import this into client code: the hash is always computed on the server.
 */

/** Uppercase hex MD5, as PayHere expects. */
export const md5Upper = (s: string) => createHash("md5").update(s, "utf8").digest("hex").toUpperCase();

/** 100 cents → "1.00"; 150000 → "1500.00" (no thousands separators). */
export function formatAmount(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new Error("amount must be a non-negative integer number of cents");
  return (cents / 100).toFixed(2);
}

/** Checkout form hash: md5U(merchant_id + order_id + amount + currency + md5U(secret)). */
export function checkoutHash(merchantId: string, orderId: string, amountCents: number, currency: string, secret: string): string {
  return md5Upper(merchantId + orderId + formatAmount(amountCents) + currency + md5Upper(secret));
}

/** Constant-time comparison of two hex strings (case-insensitive). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a.toUpperCase(), "utf8");
  const y = Buffer.from(b.toUpperCase(), "utf8");
  if (x.length !== y.length) {
    // Still burn comparable time so the length mismatch isn't trivially observable.
    timingSafeEqual(x, x);
    return false;
  }
  return timingSafeEqual(x, y);
}

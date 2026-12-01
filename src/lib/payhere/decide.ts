import type { OrderStatus } from "@/shared/i18n/locales";

import { formatAmount } from "./hash";
import { type NotifyPayload, verifyNotify } from "./verify";

/** The five checks of docs/05-payments.md §4.2. */
export type NotifyChecks = {
  sigValid: boolean; // 1. md5sig
  merchantOk: boolean; // 2. merchant_id === ours
  amountOk: boolean; // 3. payhere_amount === order amount (from OUR DB)
  currencyOk: boolean; // 4. payhere_currency === order currency
  paid: boolean; // 5. status_code === "2"
};

export function evaluateNotify(
  p: NotifyPayload,
  order: { amountCents: number; currency: string },
  merchant: { merchantId: string; secret: string },
): NotifyChecks {
  return {
    sigValid: verifyNotify(p, merchant.secret),
    merchantOk: p.merchant_id === merchant.merchantId,
    amountOk: p.payhere_amount === formatAmount(order.amountCents),
    currencyOk: p.payhere_currency === order.currency,
    paid: p.status_code === "2",
  };
}

/** Authentic = signed by PayHere for this merchant, for exactly this order's amount and currency. */
export const isAuthentic = (c: NotifyChecks) => c.sigValid && c.merchantOk && c.amountOk && c.currencyOk;

export type NotifyDecision =
  | { action: "none"; reason: string }
  | { action: "pay" } // → PAID + create entitlement (only when ALL five checks pass)
  | { action: "set"; status: "CANCELLED" | "FAILED" }
  | { action: "chargeback" }; // → CHARGEDBACK + revoke entitlement

/**
 * What to do with an order given a notify call. Every state change requires an authentic
 * notification (so nobody can cancel or charge back someone else's order with a forged POST),
 * and PAID additionally requires status "2". Repeats are no-ops (PayHere retries).
 */
export function decideNotify(current: OrderStatus, statusCode: NotifyPayload["status_code"], checks: NotifyChecks): NotifyDecision {
  if (!isAuthentic(checks)) return { action: "none", reason: "not authentic" };
  switch (statusCode) {
    case "2":
      if (current === "PAID") return { action: "none", reason: "already paid" };
      if (current === "REFUNDED" || current === "CHARGEDBACK") return { action: "none", reason: `order is ${current}` };
      return { action: "pay" }; // PENDING, or CANCELLED/FAILED (e.g. expired by the cron) — money was taken
    case "0":
      return { action: "none", reason: "pending at PayHere" };
    case "-1":
      return current === "PENDING" ? { action: "set", status: "CANCELLED" } : { action: "none", reason: `order is ${current}` };
    case "-2":
      return current === "PENDING" ? { action: "set", status: "FAILED" } : { action: "none", reason: `order is ${current}` };
    case "-3":
      return current === "PAID" ? { action: "chargeback" } : { action: "none", reason: `order is ${current}` };
  }
}

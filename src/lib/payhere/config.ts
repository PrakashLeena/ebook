import "server-only";

import { requireServerEnv, serverEnv } from "@/lib/env";

/** Sandbox vs live checkout endpoint (docs/05-payments.md §1). */
export const payhereCheckoutUrl = () =>
  serverEnv().PAYHERE_MODE === "live" ? "https://www.payhere.lk/pay/checkout" : "https://sandbox.payhere.lk/pay/checkout";

/** Merchant credentials. The secret is domain-specific in the PayHere dashboard and never logged. */
export function payhereMerchant() {
  return {
    merchantId: requireServerEnv("PAYHERE_MERCHANT_ID"),
    secret: requireServerEnv("PAYHERE_MERCHANT_SECRET"),
    currency: serverEnv().PAYHERE_CURRENCY,
  };
}

export const isPayhereConfigured = () => Boolean(serverEnv().PAYHERE_MERCHANT_ID && serverEnv().PAYHERE_MERCHANT_SECRET);

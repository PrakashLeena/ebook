import { z } from "zod";

import { md5Upper, timingSafeEqualHex } from "./hash";

/**
 * PayHere notify payload (application/x-www-form-urlencoded, all strings).
 * Only the fields we use are kept; everything else PayHere sends is ignored, never logged.
 */
export const notifySchema = z.object({
  merchant_id: z.string().min(1).max(20),
  order_id: z.string().min(1).max(64),
  payment_id: z.string().max(40).optional().default(""),
  payhere_amount: z.string().regex(/^\d{1,9}\.\d{2}$/),
  payhere_currency: z.string().regex(/^[A-Z]{3}$/),
  status_code: z.enum(["2", "0", "-1", "-2", "-3"]),
  md5sig: z.string().regex(/^[0-9A-Fa-f]{32}$/),
  status_message: z.string().max(500).optional().default(""),
  method: z.string().max(40).optional().default(""),
  card_no: z.string().max(32).optional(),
});
export type NotifyPayload = z.infer<typeof notifySchema>;

/** md5sig check: md5U(merchant_id + order_id + payhere_amount + payhere_currency + status_code + md5U(secret)). */
export function verifyNotify(
  p: { merchant_id: string; order_id: string; payhere_amount: string; payhere_currency: string; status_code: string; md5sig: string },
  secret: string,
): boolean {
  const local = md5Upper(p.merchant_id + p.order_id + p.payhere_amount + p.payhere_currency + p.status_code + md5Upper(secret));
  return timingSafeEqualHex(local, p.md5sig);
}

/** Card numbers must only ever be stored masked (PayHere sends e.g. "************1292"). */
export function maskCard(cardNo: string | undefined): string | undefined {
  if (!cardNo) return undefined;
  const last4 = cardNo.replace(/\D/g, "").slice(-4);
  return last4 ? `****${last4}` : undefined;
}

/** PayHere status_code → our order status. */
export const STATUS_FOR_CODE = {
  "2": "PAID",
  "0": "PENDING",
  "-1": "CANCELLED",
  "-2": "FAILED",
  "-3": "CHARGEDBACK",
} as const;

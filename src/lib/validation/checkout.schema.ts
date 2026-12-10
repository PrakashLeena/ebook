import { z } from "zod";

import { LANGS, ORDER_STATUSES } from "@/shared/i18n/locales";
import { TOKEN_RE } from "@/lib/payments/tokens";

import { objectId } from "./common";

export const orderIdSchema = z.string().regex(/^EB-[A-Za-z0-9_-]{16}$/);
export const downloadTokenSchema = z.string().regex(TOKEN_RE);

const name = z
  .string()
  .trim()
  .min(1)
  .max(50)
  // Letters (any script), spaces, dot, apostrophe, hyphen — nothing that could break the PayHere form.
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u);

export const buyerEmail = z.string().trim().toLowerCase().max(200).pipe(z.email());

/** Sri Lankan or international mobile: digits with optional leading +, spaces/dashes stripped. */
export const buyerPhone = z
  .string()
  .trim()
  .max(24)
  .transform((s) => s.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^\+?\d{9,15}$/));

export const buyerSchema = z.object({ firstName: name, lastName: name, email: buyerEmail, phone: buyerPhone }).strict();
export type BuyerInput = z.infer<typeof buyerSchema>;

/** POST /api/checkout — guest checkout; the price is never accepted from the client. */
export const checkoutSchema = z
  .object({
    resourceId: objectId,
    lang: z.enum(LANGS),
    buyer: buyerSchema,
    turnstileToken: z.string().min(10).max(2048),
  })
  .strict();

/** POST /api/orders/[orderId]/download — a plain HTML form post from the download page. */
export const orderDownloadSchema = z.object({ t: downloadTokenSchema, lang: z.enum(LANGS).default("en") }).strict();

/** POST /api/resend-link — always answered with the same generic message. */
export const resendLinkSchema = z
  .object({
    email: buyerEmail,
    orderId: z.string().trim().pipe(orderIdSchema),
    lang: z.enum(LANGS),
    turnstileToken: z.string().min(10).max(2048),
  })
  .strict();

/** Admin: per-order actions. */
const adminReason = z.string().trim().min(3).max(200);

/** POST /api/admin/orders/[orderId] (docs/19 T4: + mark-paid with a PayHere payment ID, cancel). */
export const adminOrderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["refund", "revoke", "grant", "resend-receipt"]) }).strict(),
  z.object({ action: z.literal("mark-paid"), paymentId: z.string().trim().regex(/^[A-Za-z0-9_-]{4,64}$/, "PayHere payment ID"), reason: adminReason }).strict(),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(200).optional() }).strict(),
]);
export type AdminOrderAction = z.infer<typeof adminOrderActionSchema>["action"];

/** POST /api/admin/orders — bulk: delete unpaid orders older than N days (dry run first). */
export const adminOrderBulkSchema = z
  .object({ action: z.literal("delete-stale"), olderThanDays: z.number().int().min(7).max(365).default(7), dryRun: z.boolean().default(true) })
  .strict();

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** /admin/orders + CSV export query (every field optional; invalid → ignored). */
export const adminOrderListSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  item: z.string().regex(/^[a-f\d]{24}$/i).optional().catch(undefined),
  sort: z.enum(["new", "old", "amount-desc", "amount-asc"]).catch("new"),
});
export type AdminOrderListQuery = z.infer<typeof adminOrderListSchema>;

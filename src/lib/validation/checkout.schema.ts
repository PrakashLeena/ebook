import { z } from "zod";

import { LANGS } from "@/shared/i18n/locales";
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
export const adminOrderActionSchema = z.object({ action: z.enum(["refund", "revoke", "grant", "resend-receipt"]) }).strict();
export type AdminOrderAction = z.infer<typeof adminOrderActionSchema>["action"];

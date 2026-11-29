import { z } from "zod";

import { LANGS } from "@/lib/i18n/locales";

import { objectId } from "./common";

/** POST /api/checkout — the price is never accepted from the client. */
export const checkoutSchema = z
  .object({
    resourceId: objectId,
    lang: z.enum(LANGS),
    turnstileToken: z.string().min(10).max(2048),
  })
  .strict();

export const orderIdSchema = z.string().regex(/^EB-[A-Za-z0-9_-]{16}$/);

/** Admin: refund an order. */
export const adminOrderActionSchema = z.object({ action: z.literal("refund") }).strict();

/** Admin: grant / revoke access to a paid resource for a user (by email). */
export const adminEntitlementSchema = z
  .object({
    action: z.enum(["grant", "revoke"]),
    email: z.email().trim().toLowerCase().max(200),
    resourceId: objectId,
  })
  .strict();

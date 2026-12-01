import { z } from "zod";

import { LANGS } from "@/shared/i18n/locales";

/** POST /api/contact body. `.strict()` rejects unknown keys. */
export const contactSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.email().trim().toLowerCase().max(200),
    message: z.string().trim().min(10).max(4000),
    lang: z.enum(LANGS),
    turnstileToken: z.string().min(10).max(2048),
  })
  .strict();

export type ContactInput = z.infer<typeof contactSchema>;

/** Hard cap on the JSON body size (bytes) before parsing. */
export const CONTACT_MAX_BODY = 16 * 1024;

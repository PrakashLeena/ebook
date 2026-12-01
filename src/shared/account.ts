import { z } from "zod";

import { LANGS, LEVELS } from "./i18n/locales";

export const accountProfileSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().email(),
    preferredLang: z.enum(LANGS).optional(),
    preferredMedium: z.enum(LANGS).optional(),
    level: z.enum(LEVELS).optional(),
    grade: z.number().int().min(6).max(10).optional(),
    phone: z.string().optional(),
  })
  .strict();

export const accountSessionSchema = z
  .object({
    id: z.string().min(1),
    createdAt: z.string().datetime(),
    userAgent: z.string().nullable().optional(),
    ipAddress: z.string().nullable().optional(),
    current: z.boolean().optional(),
  })
  .strict();

export const accountResponseSchema = z
  .object({ profile: accountProfileSchema, sessions: z.array(accountSessionSchema).max(2) })
  .strict();

export type AccountProfile = z.infer<typeof accountProfileSchema>;
export type AccountSession = z.infer<typeof accountSessionSchema>;

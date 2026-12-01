import { z } from "zod";

import { LANGS } from "./i18n/locales";

const l3Schema = z.object({ ta: z.string(), en: z.string(), si: z.string() }).strict();
const partialL3Schema = l3Schema.partial().strict();

export const libraryItemSchema = z
  .object({
    resourceId: z.string().regex(/^[a-f\d]{24}$/i),
    title: l3Schema,
    customTitle: partialL3Schema.optional(),
    medium: z.enum(LANGS),
    pageCount: z.number().int().positive(),
    lastReadPage: z.number().int().min(1),
    coverUrl: z.string().url().optional(),
  })
  .strict();

export const libraryListResponseSchema = z.object({ items: z.array(libraryItemSchema) }).strict();

export const libraryDetailResponseSchema = z
  .object({
    item: libraryItemSchema
      .extend({
        orderId: z.string().regex(/^EB-[A-Za-z0-9_-]{16}$/),
        watermark: z.object({ name: z.string(), email: z.string() }).strict(),
      })
      .strict(),
  })
  .strict();

export type LibraryItem = z.infer<typeof libraryItemSchema>;
export type LibraryDetail = z.infer<typeof libraryDetailResponseSchema>["item"];

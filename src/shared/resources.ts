import { z } from "zod";

import { LANGS, LEVELS, PARTS, RESOURCE_MIMES, type L3, type Lang, type Level, type Part, type Term, isTerm } from "./i18n/locales";

const l3Schema = z.object({ ta: z.string(), en: z.string(), si: z.string() }).strict();
const partialL3Schema = l3Schema.partial().strict();
const termSchema = z.custom<Term>((value): value is Term => isTerm(value));

export type ResourceItem = {
  id: string;
  slug: string;
  categoryId: string;
  sourceId?: string;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  title: L3;
  customTitle?: Partial<L3>;
  isPaid: boolean;
  priceCents?: number;
  sizeBytes: number;
  pages?: number;
  pageCount?: number;
  mime: (typeof RESOURCE_MIMES)[number];
};

export type MobileResourceDetail = {
  id: string;
  slug: string;
  level: Level;
  subjectId: string;
  medium: Lang;
  title: L3;
  customTitle?: Partial<L3>;
  description?: Partial<L3>;
  isPaid: boolean;
  priceCents?: number;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  sizeBytes: number;
  pages?: number;
  pageCount?: number;
  mime: (typeof RESOURCE_MIMES)[number];
};

const resourceItemSchema = z
  .object({
    id: z.string().regex(/^[a-f\d]{24}$/i),
    slug: z.string().min(1),
    categoryId: z.string().min(1),
    sourceId: z.string().optional(),
    year: z.number().int().optional(),
    grade: z.number().int().optional(),
    term: termSchema.optional(),
    part: z.enum(PARTS),
    title: l3Schema,
    customTitle: partialL3Schema.optional(),
    isPaid: z.boolean(),
    priceCents: z.number().int().positive().optional(),
    sizeBytes: z.number().int().nonnegative(),
    pages: z.number().int().positive().optional(),
    pageCount: z.number().int().positive().optional(),
    mime: z.enum(RESOURCE_MIMES),
  })
  .strict();

export const resourceListResponseSchema = z.object({ items: z.array(resourceItemSchema) }).strict();

export const resourceDetailResponseSchema = z
  .object({
    resource: z
      .object({
        id: z.string().regex(/^[a-f\d]{24}$/i),
        slug: z.string().min(1),
        level: z.enum(LEVELS),
        subjectId: z.string().regex(/^[a-f\d]{24}$/i),
        medium: z.enum(LANGS),
        title: l3Schema,
        customTitle: partialL3Schema.optional(),
        description: partialL3Schema.optional(),
        isPaid: z.boolean(),
        priceCents: z.number().int().positive().optional(),
        year: z.number().int().optional(),
        grade: z.number().int().optional(),
        term: termSchema.optional(),
        part: z.enum(PARTS),
        sizeBytes: z.number().int().nonnegative(),
        pages: z.number().int().positive().optional(),
        pageCount: z.number().int().positive().optional(),
        mime: z.enum(RESOURCE_MIMES),
      })
      .strict(),
  })
  .strict();

export type ResourceListResponse = z.infer<typeof resourceListResponseSchema>;
export type ResourceDetailResponse = z.infer<typeof resourceDetailResponseSchema>;

export const hubResponseSchema = z
  .object({
    subjects: z.array(
      z
        .object({
          subjectId: z.string().regex(/^[a-f\d]{24}$/i),
          years: z.array(z.object({ year: z.number().int(), slug: z.string().min(1) }).strict()),
        })
        .strict(),
    ),
  })
  .strict();

export type HubResponse = z.infer<typeof hubResponseSchema>;

export const appConfigResponseSchema = z
  .object({ turnstileSiteKey: z.string().min(1).nullable() })
  .strict();

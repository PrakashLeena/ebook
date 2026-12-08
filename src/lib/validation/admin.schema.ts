import { z } from "zod";

import { GRADES, LANGS, LEVELS, OL_GRADE, PARTS, SOURCE_TYPES, STREAMS, SUBJECT_GROUPS, SYLLABI } from "@/shared/i18n/locales";

import { objectId, sha256Hex, slug, year } from "./common";

/**
 * Admin schemas — shared by the forms (client-side validation) and the /api/admin/* routes.
 * Zod 4 can't `.extend()` a refined object, so each schema = base object + shared refinements.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
export const l3Schema = z.object({ ta: text(300), en: text(300), si: text(300) }).strict();

export const MAX_PRICE_CENTS = 10_000_000; // LKR 100,000
const priceCents = z.number().int().min(100).max(MAX_PRICE_CENTS);

// ── Resources ───────────────────────────────────────────────────────────────────────────────

export const resourceMetaShape = {
  medium: z.enum(LANGS),
  level: z.enum(LEVELS),
  subjectId: objectId,
  categoryId: objectId,
  sourceId: objectId.optional(),
  year: year.optional(),
  grade: z.number().int().min(6).max(OL_GRADE).optional(),
  term: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  part: z.enum(PARTS),
  syllabus: z.enum(SYLLABI).optional(),
  isPaid: z.boolean(),
  priceCents: priceCents.optional(),
  watermark: z.boolean(),
  maxDownloadsPerPurchase: z.number().int().min(1).max(50),
  customTitle: l3Schema.optional(),
};

type MetaLike = {
  level?: string;
  grade?: number;
  term?: number;
  isPaid?: boolean;
  priceCents?: number;
};

/** Same invariants as the Resource model (checked before any R2 work happens). */
export function refineResourceMeta(v: MetaLike, ctx: z.RefinementCtx) {
  if (v.isPaid && v.priceCents == null) ctx.addIssue({ code: "custom", message: "Paid resources need a price", path: ["priceCents"] });
  if (v.level === "grade" && v.grade == null) ctx.addIssue({ code: "custom", message: "Choose a grade", path: ["grade"] });
  if (v.level === "grade" && v.grade != null && v.grade > 10) ctx.addIssue({ code: "custom", message: "Grade 11 papers go under O/L", path: ["grade"] });
  if (v.level === "al" && v.grade != null) ctx.addIssue({ code: "custom", message: "A/L papers have no grade", path: ["grade"] });
  if (v.level === "ol" && v.grade != null && v.grade !== OL_GRADE) ctx.addIssue({ code: "custom", message: "O/L only uses grade 11", path: ["grade"] });
  if (v.level === "ol" && v.grade != null && v.term == null) ctx.addIssue({ code: "custom", message: "Grade 11 term papers need a term", path: ["term"] });
  if (v.term != null && v.grade == null) ctx.addIssue({ code: "custom", message: "Term papers need a grade", path: ["grade"] });
}

/** The upload form's own schema: the same fields and rules the API applies. */
export const resourceMetaSchema = z.object(resourceMetaShape).strict().superRefine(refineResourceMeta);
export type ResourceMetaInput = z.infer<typeof resourceMetaSchema>;

export const uploadRefSchema = z
  .object({
    tmpKey: z.string().regex(/^uploads\/tmp\/[a-f0-9-]{36}\.pdf$/),
    size: z.number().int().min(1).max(200 * 1024 * 1024),
    sha256: sha256Hex,
  })
  .strict();

/** POST /api/admin/resources/[id]/thumbnail — page-1 WebP rendered in the admin browser (docs/09 §B4). */
export const thumbnailSchema = z
  .object({
    upload: z
      .object({
        tmpKey: z.string().regex(/^uploads\/tmp\/[a-f0-9-]{36}\.webp$/),
        size: z.number().int().min(100).max(400 * 1024),
        sha256: sha256Hex,
      })
      .strict(),
    width: z.number().int().min(100).max(1200),
    height: z.number().int().min(100).max(2400),
  })
  .strict();

export type ThumbnailInput = z.infer<typeof thumbnailSchema>;

export const PUBLISH_STATES = ["draft", "published"] as const;

export const createResourceSchema = z
  .object({ ...resourceMetaShape, upload: uploadRefSchema, status: z.enum(PUBLISH_STATES) })
  .strict()
  .superRefine(refineResourceMeta);
export type CreateResourceInput = z.infer<typeof createResourceSchema>;

/** PATCH /api/admin/resources/[id]: any subset; "price" + "paid" handled as one move. */
export const updateResourceSchema = z
  .object(resourceMetaShape)
  .partial()
  .extend({
    customTitle: l3Schema.nullable().optional(), // null clears the override
    upload: uploadRefSchema.optional(), // replace the file
    status: z.enum(["draft", "published", "archived"]).optional(),
  })
  .strict();
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;

export const BULK_MAX = 50;

export const bulkCreateSchema = z
  .object({
    shared: z
      .object({
        medium: z.enum(LANGS),
        level: z.enum(LEVELS),
        subjectId: objectId,
        categoryId: objectId,
        sourceId: objectId.optional(),
        isPaid: z.boolean(),
        priceCents: priceCents.optional(),
        status: z.enum(PUBLISH_STATES),
      })
      .strict(),
    rows: z
      .array(
        z
          .object({
            year: year.optional(),
            grade: z.number().int().min(6).max(OL_GRADE).optional(),
            term: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
            part: z.enum(PARTS),
            upload: uploadRefSchema,
          })
          .strict(),
      )
      .min(1)
      .max(BULK_MAX),
  })
  .strict()
  .superRefine((v, ctx) => {
    v.rows.forEach((row, i) =>
      refineResourceMeta({ ...v.shared, ...row }, {
        ...ctx,
        addIssue: (issue: z.core.$ZodRawIssue) => ctx.addIssue({ ...issue, path: ["rows", i, ...(issue.path ?? [])] }),
      } as z.RefinementCtx),
    );
  });
export type BulkCreateInput = z.infer<typeof bulkCreateSchema>;

export const bulkActionSchema = z
  .object({
    ids: z.array(objectId).min(1).max(200),
    action: z.enum(["publish", "unpublish", "archive", "setPrice", "makeFree", "makePaid"]),
    priceCents: priceCents.optional(),
  })
  .strict()
  .refine((v) => v.action !== "setPrice" || v.priceCents != null, { message: "Price required", path: ["priceCents"] });

/** Hard delete (docs/18 S1): the admin typed DELETE in the confirmation modal. */
export const MAX_DELETE = 50;
export const hardDeleteSchema = z
  .object({
    ids: z.array(objectId).min(1).max(MAX_DELETE),
    confirm: z.literal("DELETE"),
  })
  .strict();

/** `?hard=1` on DELETE /api/admin/resources/[id] — without it nothing is deleted. */
export const hardDeleteQuerySchema = z.object({ hard: z.literal("1") });

/** `?ids=a,b,c` for the delete preview. */
export const deletePlanQuerySchema = z.object({
  ids: z
    .string()
    .max(25 * MAX_DELETE + MAX_DELETE)
    .transform((s) => s.split(",").filter(Boolean))
    .pipe(z.array(objectId).min(1).max(MAX_DELETE)),
});

export const duplicateQuerySchema = z.object({ sha256: sha256Hex, medium: z.enum(LANGS) }).strict();

// ── Catalog entities ────────────────────────────────────────────────────────────────────────

const order = z.number().int().min(0).max(10_000);

export const subjectSchema = z
  .object({
    slug,
    level: z.enum(LEVELS),
    names: l3Schema,
    shortNames: l3Schema.optional(),
    streams: z.array(z.enum(STREAMS)).max(STREAMS.length),
    primaryStream: z.enum(STREAMS).optional(),
    grades: z.array(z.number().int().min(GRADES[0]).max(GRADES[GRADES.length - 1])).max(GRADES.length),
    mediums: z.array(z.enum(LANGS)).min(1).max(3),
    group: z.enum(SUBJECT_GROUPS).optional(),
    order,
    active: z.boolean(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.level === "al" && v.streams.length === 0) ctx.addIssue({ code: "custom", message: "Pick at least one stream", path: ["streams"] });
    if (v.level !== "al" && v.streams.length > 0) ctx.addIssue({ code: "custom", message: "Only A/L subjects have streams", path: ["streams"] });
    if (v.primaryStream && !v.streams.includes(v.primaryStream)) ctx.addIssue({ code: "custom", message: "Primary stream must be one of the streams", path: ["primaryStream"] });
    if (v.level === "grade" && v.grades.length === 0) ctx.addIssue({ code: "custom", message: "Pick at least one grade", path: ["grades"] });
    if (v.level !== "grade" && v.grades.length > 0) ctx.addIssue({ code: "custom", message: "Only grade-level subjects have grades", path: ["grades"] });
  });

export const categorySchema = z
  .object({
    slug,
    names: l3Schema,
    singular: l3Schema,
    levels: z.array(z.enum(LEVELS)).min(1),
    streams: z.array(z.enum(STREAMS)),
    subjectIds: z.array(objectId).max(200),
    isDefault: z.boolean(),
    supportsYearRange: z.boolean(),
    defaultPaid: z.boolean(),
    defaultPriceCents: priceCents.optional(),
    order,
    active: z.boolean(),
  })
  .strict();

export const sourceSchema = z
  .object({
    slug,
    type: z.enum(SOURCE_TYPES),
    names: l3Schema,
    shortNames: l3Schema.optional(),
    showAsGradeChip: z.boolean(),
    order,
    active: z.boolean(),
  })
  .strict();

export const presetSchema = z
  .object({
    slug,
    names: l3Schema,
    level: z.enum(LEVELS),
    stream: z.enum(STREAMS).optional(),
    subjectIds: z.array(objectId).min(1).max(6),
    order,
    active: z.boolean(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.level === "al" && !v.stream) ctx.addIssue({ code: "custom", message: "A/L presets need a stream", path: ["stream"] });
    if (v.level !== "al" && v.stream) ctx.addIssue({ code: "custom", message: "Only A/L presets have a stream", path: ["stream"] });
  });

export const CATALOG_ENTITIES = ["subjects", "categories", "sources", "presets"] as const;
export type CatalogEntity = (typeof CATALOG_ENTITIES)[number];
export const catalogSchemas = {
  subjects: subjectSchema,
  categories: categorySchema,
  sources: sourceSchema,
  presets: presetSchema,
} as const;

// ── Dictionary & users ──────────────────────────────────────────────────────────────────────

export const dictionaryUpdateSchema = z.object({ value: l3Schema }).strict();

export const userActionSchema = z.object({ action: z.enum(["promote", "demote", "ban", "unban"]) }).strict();

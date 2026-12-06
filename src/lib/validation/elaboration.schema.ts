import { z } from "zod";

import { LANGS, LEVELS, OL_GRADE } from "@/shared/i18n/locales";

import { l3Schema, MAX_PRICE_CENTS, refineResourceMeta } from "./admin.schema";
import { objectId, sha256Hex, year } from "./common";
import { MAX_HTML_BYTES, MAX_UPLOAD_BYTES } from "./upload.schema";

/** Admin → Elaborations (docs/15 P1): HTML notes, or HTML animation + audio (+ optional phone HTML). */
export const ELAB_ADMIN_FORMATS = ["html-notes", "html-video"] as const;
export type ElabAdminFormat = (typeof ELAB_ADMIN_FORMATS)[number];

const tmp = (ext: string) => new RegExp(`^uploads/tmp/[a-f0-9-]{36}\\.(?:${ext})$`);

export const htmlUploadSchema = z
  .object({ tmpKey: z.string().regex(tmp("html")), size: z.number().int().min(1).max(MAX_HTML_BYTES), sha256: sha256Hex })
  .strict();
export const audioUploadSchema = z
  .object({ tmpKey: z.string().regex(tmp("m4a|mp3|aac|ogg")), size: z.number().int().min(1).max(MAX_UPLOAD_BYTES), sha256: sha256Hex })
  .strict();

const priceCents = z.number().int().min(100).max(MAX_PRICE_CENTS);
const grade = z.number().int().min(6).max(OL_GRADE);
const term = z.union([z.literal(1), z.literal(2), z.literal(3)]);
/** Duration the admin browser read from the audio (used only when the server cannot parse it). */
const durationHint = z.number().int().min(1).max(24 * 3600);

const shape = {
  format: z.enum(ELAB_ADMIN_FORMATS),
  medium: z.enum(LANGS),
  level: z.enum(LEVELS),
  subjectId: objectId,
  year: year.optional(),
  grade: grade.optional(),
  term: term.optional(),
  relatedPaperId: objectId.optional(),
  isPaid: z.boolean(),
  priceCents: priceCents.optional(),
  customTitle: l3Schema.optional(),
  questionCount: z.number().int().min(1).max(1000).optional(),
};

/** POST /api/admin/elaborations */
export const createElaborationSchema = z
  .object({
    ...shape,
    status: z.enum(["draft", "published"]),
    html: htmlUploadSchema,
    mobileHtml: htmlUploadSchema.optional(),
    audio: audioUploadSchema.optional(),
    durationSecHint: durationHint.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    refineResourceMeta(v, ctx);
    if (v.format === "html-video" && !v.audio) ctx.addIssue({ code: "custom", message: "Add the audio file", path: ["audio"] });
    if (v.format === "html-notes" && (v.audio || v.mobileHtml)) {
      ctx.addIssue({ code: "custom", message: "Notes are one HTML file (no audio / mobile page)", path: ["format"] });
    }
  });
export type CreateElaborationInput = z.infer<typeof createElaborationSchema>;

/** PATCH /api/admin/elaborations/[id]: any subset; files replace independently. */
export const updateElaborationSchema = z
  .object({
    medium: shape.medium,
    level: shape.level,
    subjectId: shape.subjectId,
    year: year.nullable(),
    grade: grade.nullable(),
    term: term.nullable(),
    relatedPaperId: objectId.nullable(),
    isPaid: z.boolean(),
    priceCents: priceCents,
    customTitle: l3Schema.nullable(),
    questionCount: z.number().int().min(1).max(1000).nullable(),
    status: z.enum(["draft", "published", "archived"]),
    html: htmlUploadSchema,
    mobileHtml: htmlUploadSchema.nullable(), // null removes the phone page
    audio: audioUploadSchema,
    durationSecHint: durationHint,
  })
  .partial()
  .strict();
export type UpdateElaborationInput = z.infer<typeof updateElaborationSchema>;

/** GET /api/admin/elaborations/papers — past papers to link an elaboration to. */
export const relatedPapersQuerySchema = z
  .object({
    subjectId: objectId,
    medium: z.enum(LANGS),
    year: z.coerce.number().int().min(1990).max(2100).optional(),
  })
  .strict();

import { z } from "zod";

import { MCQ_KEY_RE, MCQ_MAX_QUESTIONS } from "@/shared/mcq";

import { objectId } from "./common";

/** docs/18 S5: duration bounds (5 min … 4 h). */
export const MCQ_DURATION = { min: 300, max: 14_400 } as const;
/** Upload caps: the HTML/JSON source and the images sent alongside (data: URLs, ~3.5 MB total). */
export const MCQ_SOURCE_MAX = 3_000_000;
export const MCQ_IMAGES_MAX = 60;
export const MCQ_IMAGE_MAX_CHARS = 1_400_000;

const key = z.string().regex(MCQ_KEY_RE, "option key must be 1–9 or a–h");
const rich = (max: number) => z.string().max(max, `longer than ${max} characters`);

/** The upload JSON (docs/18 S5). Strict, so a misspelt field is reported with its line. */
export const mcqJsonSchema = z
  .object({
    title: z.object({ en: z.string().max(300).optional(), ta: z.string().max(300).optional(), si: z.string().max(300).optional() }).strict().optional(),
    durationSec: z.number().int().min(MCQ_DURATION.min).max(MCQ_DURATION.max).optional(),
    questions: z
      .array(
        z
          .object({
            n: z.number().int().min(1).max(MCQ_MAX_QUESTIONS),
            text: rich(30_000).min(1, "question text is empty"),
            options: z.array(z.object({ key, text: rich(20_000) }).strict()).min(2, "at least 2 options").max(9),
            answer: key.optional(),
            explanation: rich(60_000).optional(),
            image: z.string().max(MCQ_IMAGE_MAX_CHARS).optional(),
            marks: z.number().int().min(1).max(10).optional(),
            layout: z.enum(["row", "grid", "list", "figure"]).optional(),
          })
          .strict(),
      )
      .min(1, "no questions")
      .max(MCQ_MAX_QUESTIONS),
  })
  .strict();

export type McqJson = z.infer<typeof mcqJsonSchema>;

const imageName = z.string().regex(/^[\w .()-]{1,120}$/, "bad image file name");
const dataImage = z
  .string()
  .max(MCQ_IMAGE_MAX_CHARS, "image too large (max ~1 MB)")
  .regex(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/, "images must be PNG, JPEG, GIF or WebP");

/** POST /api/admin/mcq — check (dryRun) or save a set. The server re-parses `source` every time. */
export const mcqUploadSchema = z
  .object({
    format: z.enum(["json", "html"]),
    source: z.string().min(1).max(MCQ_SOURCE_MAX, "file too large (max 3 MB)"),
    images: z
      .record(imageName, dataImage)
      .optional()
      .refine((r) => !r || Object.keys(r).length <= MCQ_IMAGES_MAX, `at most ${MCQ_IMAGES_MAX} images`),
    paperId: objectId,
    durationSec: z.number().int().min(MCQ_DURATION.min).max(MCQ_DURATION.max).optional(),
    dryRun: z.boolean().default(false),
    publish: z.boolean().default(false),
  })
  .strict();

export const mcqPatchSchema = z.object({ status: z.enum(["draft", "published"]) }).strict();

export const mcqPapersQuerySchema = z.object({ q: z.string().trim().max(80).optional() }).strict();

/** POST /api/practice/[slug]/submit. Answers: question number → option key. */
export const practiceSubmitSchema = z
  .object({
    token: z.string().min(20).max(600),
    answers: z
      .record(z.string().regex(/^\d{1,3}$/), key)
      .refine((r) => Object.keys(r).length <= MCQ_MAX_QUESTIONS, "too many answers"),
  })
  .strict();

export const practiceSlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(200);

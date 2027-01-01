import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { LANGS } from "@/shared/i18n/locales";
import { MCQ_DEFAULT_DURATION_SEC, MCQ_MAX_QUESTIONS } from "@/shared/mcq";

import { baseOptions, intMin, L3Schema, slugField } from "./shared";

/**
 * MCQ Practice set (docs/18 S5). Linked to one past paper (medium / year / subject come from it).
 * `answer` and `explanation` never leave the server before a submit — public queries project them
 * out (src/lib/db/queries/practice.ts). Question HTML is sanitised at upload (src/lib/mcq/html.ts).
 */
const OptionSchema = new Schema({ key: { type: String, required: true, match: /^(?:[1-9]|[a-hA-H])$/ }, html: { type: String, default: "", maxlength: 60_000 } }, { _id: false, strict: "throw" });

const QuestionSchema = new Schema(
  {
    n: { type: Number, required: true, min: 1, max: MCQ_MAX_QUESTIONS },
    html: { type: String, required: true, maxlength: 60_000 },
    options: { type: [OptionSchema], required: true },
    answer: { type: String, match: /^(?:[0-9]|[a-hA-H])$/ }, // 0 accepts every choice
    explanation: { type: String, maxlength: 120_000 },
    marks: { type: Number, default: 1, min: 1, max: 10 },
    layout: { type: String, enum: ["row", "grid", "list", "figure"], default: "grid" },
  },
  { _id: false, strict: "throw" },
);

const McqSetSchema = new Schema(
  {
    slug: slugField,
    level: { type: String, enum: ["al", "ol"], required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    medium: { type: String, enum: LANGS, required: true },
    year: { type: Number, min: 1990, max: 2100, validate: intMin(1990) },
    paperId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    title: { type: L3Schema, required: true },
    durationSec: { type: Number, default: MCQ_DEFAULT_DURATION_SEC, min: 300, max: 14_400 },
    questions: { type: [QuestionSchema], required: true },
    questionCount: { type: Number, required: true, validate: intMin(1) },
    status: { type: String, enum: ["draft", "published"], default: "draft", required: true },
    practiceFree: { type: Boolean, default: true, required: true },
    /** "upload" = linked to a past paper; "elaboration" = synced from an elaboration (paperId then holds that elaboration's id). */
    origin: { type: String, enum: ["upload", "elaboration"], default: "upload" },
    /** Source format + sha256 of the uploaded file (audit / "same file again"). */
    sourceFormat: { type: String, enum: ["json", "html"], required: true },
    sourceSha256: { type: String, match: /^[a-f0-9]{64}$/ },
    publishedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  baseOptions,
);

McqSetSchema.index({ slug: 1 }, { unique: true });
McqSetSchema.index({ paperId: 1 }, { unique: true });
McqSetSchema.index({ subjectId: 1, medium: 1, status: 1, year: -1 });

export type McqSetAttrs = InferSchemaType<typeof McqSetSchema>;

export const McqSet: Model<McqSetAttrs> = (models.McqSet as Model<McqSetAttrs> | undefined) ?? model<McqSetAttrs>("McqSet", McqSetSchema);

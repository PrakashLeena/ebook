import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * Where a student stopped in an item they can open without an entitlement row of their own —
 * free elaborations (last reader page) — and the video position of any elaboration
 * (docs/14 R5.2 "continue watching"). Paid PDF page progress stays on Entitlement.lastReadPage.
 */
const ReadingProgressSchema = new Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    lastReadPage: { type: Number, validate: intMin(1) },
    lastPositionSec: { type: Number, min: 0, max: 24 * 3600 },
  },
  baseOptions,
);

ReadingProgressSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export type ReadingProgressAttrs = InferSchemaType<typeof ReadingProgressSchema>;

export const ReadingProgress: Model<ReadingProgressAttrs> =
  (models.ReadingProgress as Model<ReadingProgressAttrs> | undefined) ??
  model<ReadingProgressAttrs>("ReadingProgress", ReadingProgressSchema);

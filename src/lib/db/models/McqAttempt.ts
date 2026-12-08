import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * A signed-in student's graded practice attempt (docs/18 S5). Anonymous attempts are graded but
 * not stored. `attemptId` (the token's random id) is unique per user, so a double submit of the
 * same attempt is stored once.
 */
const McqAttemptSchema = new Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    setId: { type: Schema.Types.ObjectId, ref: "McqSet", required: true },
    attemptId: { type: String, required: true, maxlength: 40 },
    score: { type: Number, required: true, validate: intMin(0) },
    total: { type: Number, required: true, validate: intMin(0) },
    correct: { type: Number, required: true, validate: intMin(0) },
    wrong: { type: Number, required: true, validate: intMin(0) },
    unanswered: { type: Number, required: true, validate: intMin(0) },
    /** question number → chosen option key */
    answers: { type: Map, of: String, default: undefined },
    startedAt: { type: Date, required: true },
    submittedAt: { type: Date, required: true },
    timeUsedSec: { type: Number, required: true, validate: intMin(0) },
    overtime: { type: Boolean, default: false },
  },
  baseOptions,
);

McqAttemptSchema.index({ userId: 1, attemptId: 1 }, { unique: true });
McqAttemptSchema.index({ userId: 1, submittedAt: -1 });
McqAttemptSchema.index({ setId: 1 });

export type McqAttemptAttrs = InferSchemaType<typeof McqAttemptSchema>;

export const McqAttempt: Model<McqAttemptAttrs> =
  (models.McqAttempt as Model<McqAttemptAttrs> | undefined) ?? model<McqAttemptAttrs>("McqAttempt", McqAttemptSchema);

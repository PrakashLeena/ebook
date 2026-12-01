import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { GRADES, LANGS, LEVELS, STREAMS, SUBJECT_GROUPS } from "@/shared/i18n/locales";

import { baseOptions, intMin, L3Schema, slugField } from "./shared";

const SubjectSchema = new Schema(
  {
    slug: slugField, // unique per level
    level: { type: String, enum: LEVELS, required: true },
    names: { type: L3Schema, required: true },
    shortNames: { type: L3Schema }, // "ET", "BST", "SFT"
    streams: { type: [{ type: String, enum: STREAMS }], default: [] }, // A/L only
    primaryStream: { type: String, enum: STREAMS }, // canonical URL stream (A/L)
    grades: { type: [{ type: Number, enum: GRADES }], default: [] }, // grade level only
    mediums: {
      type: [{ type: String, enum: LANGS }],
      default: () => [...LANGS],
      validate: { validator: (v: string[]) => v.length > 0, message: "at least one medium" },
    },
    group: { type: String, enum: SUBJECT_GROUPS }, // O/L list grouping (core / basket)
    order: { type: Number, default: 0, validate: intMin(0) },
    icon: { type: String, trim: true, maxlength: 40 }, // lucide icon name
    active: { type: Boolean, default: true },
  },
  baseOptions,
);

SubjectSchema.pre("validate", function () {
  if (this.level === "al") {
    if (this.streams.length === 0) this.invalidate("streams", "A/L subjects need at least one stream");
    if (!this.primaryStream && this.streams.length > 0) this.primaryStream = this.streams[0];
    if (this.primaryStream && !this.streams.includes(this.primaryStream)) {
      this.invalidate("primaryStream", "primaryStream must be one of streams");
    }
  } else if (this.streams.length > 0 || this.primaryStream) {
    this.invalidate("streams", "only A/L subjects have streams");
  }
  if (this.level === "grade" && this.grades.length === 0) {
    this.invalidate("grades", "grade-level subjects need at least one grade");
  }
  if (this.level !== "grade" && this.grades.length > 0) {
    this.invalidate("grades", "only grade-level subjects have grades");
  }
});

SubjectSchema.index({ level: 1, slug: 1 }, { unique: true });
SubjectSchema.index({ level: 1, streams: 1, order: 1 });
SubjectSchema.index({ level: 1, grades: 1 });

export type SubjectAttrs = InferSchemaType<typeof SubjectSchema>;

export const Subject: Model<SubjectAttrs> =
  (models.Subject as Model<SubjectAttrs> | undefined) ?? model<SubjectAttrs>("Subject", SubjectSchema);

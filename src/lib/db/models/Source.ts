import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { SOURCE_TYPES } from "@/shared/i18n/locales";

import { baseOptions, intMin, L3Schema, slugField } from "./shared";

const SourceSchema = new Schema(
  {
    slug: { ...slugField, unique: true },
    type: { type: String, enum: SOURCE_TYPES, required: true },
    names: { type: L3Schema, required: true },
    shortNames: { type: L3Schema },
    showAsGradeChip: { type: Boolean, default: false }, // grade-page filter chip
    order: { type: Number, default: 0, validate: intMin(0) },
    active: { type: Boolean, default: true },
  },
  baseOptions,
);

SourceSchema.index({ type: 1, order: 1 });

export type SourceAttrs = InferSchemaType<typeof SourceSchema>;

export const Source: Model<SourceAttrs> =
  (models.Source as Model<SourceAttrs> | undefined) ?? model<SourceAttrs>("Source", SourceSchema);

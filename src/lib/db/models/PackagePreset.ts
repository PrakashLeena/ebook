import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { LEVELS, STREAMS } from "@/shared/i18n/locales";

import { baseOptions, intMin, L3Schema, slugField } from "./shared";

const PackagePresetSchema = new Schema(
  {
    slug: { ...slugField, unique: true },
    names: { type: L3Schema, required: true },
    level: { type: String, enum: LEVELS, required: true },
    stream: { type: String, enum: STREAMS }, // A/L presets only
    subjectIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
      validate: { validator: (v: unknown[]) => v.length > 0, message: "at least one subject" },
    },
    order: { type: Number, default: 0, validate: intMin(0) },
    active: { type: Boolean, default: true },
  },
  baseOptions,
);

PackagePresetSchema.pre("validate", function () {
  if (this.level === "al" && !this.stream) this.invalidate("stream", "A/L presets need a stream");
  if (this.level !== "al" && this.stream) this.invalidate("stream", "only A/L presets have a stream");
});

PackagePresetSchema.index({ level: 1, stream: 1, order: 1 });

export type PackagePresetAttrs = InferSchemaType<typeof PackagePresetSchema>;

export const PackagePreset: Model<PackagePresetAttrs> =
  (models.PackagePreset as Model<PackagePresetAttrs> | undefined) ??
  model<PackagePresetAttrs>("PackagePreset", PackagePresetSchema);

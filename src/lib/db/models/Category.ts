import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { LEVELS, STREAMS } from "@/shared/i18n/locales";

import { baseOptions, intMin, L3Schema, slugField } from "./shared";

const CategorySchema = new Schema(
  {
    slug: { ...slugField, unique: true },
    names: { type: L3Schema, required: true }, // plural (tab label)
    singular: { type: L3Schema, required: true }, // used in generated titles
    levels: {
      type: [{ type: String, enum: LEVELS }],
      validate: { validator: (v: string[]) => v.length > 0, message: "at least one level" },
    },
    streams: { type: [{ type: String, enum: STREAMS }], default: [] }, // empty = all streams
    subjectIds: { type: [{ type: Schema.Types.ObjectId, ref: "Subject" }], default: [] }, // empty = all
    isDefault: { type: Boolean, default: false }, // always shown (with empty state)
    supportsYearRange: { type: Boolean, default: false }, // shows year-range ZIP
    defaultPaid: { type: Boolean, default: false },
    defaultPriceCents: { type: Number, validate: intMin(100) },
    order: { type: Number, default: 0, validate: intMin(0) },
    active: { type: Boolean, default: true },
  },
  baseOptions,
);

CategorySchema.index({ levels: 1, order: 1 });

export type CategoryAttrs = InferSchemaType<typeof CategorySchema>;

export const Category: Model<CategoryAttrs> =
  (models.Category as Model<CategoryAttrs> | undefined) ?? model<CategoryAttrs>("Category", CategorySchema);

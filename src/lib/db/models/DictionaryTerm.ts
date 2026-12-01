import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { DICTIONARY_GROUPS } from "@/shared/i18n/locales";

import { baseOptions, L3Schema } from "./shared";

/**
 * Editable copy of src/lib/i18n/dictionary.ts. The code file is the default; DB rows override it
 * so an admin can fix a spelling without a deploy (affected resource titles are then regenerated).
 * Keys: "physics" style slugs; subjects are "<level>:<slug>"; category singulars "<slug>:singular".
 */
const DictionaryTermSchema = new Schema(
  {
    group: { type: String, enum: DICTIONARY_GROUPS, required: true },
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      match: [/^[a-z0-9:-]+$/, "key must be lowercase ASCII (a-z 0-9 : -)"],
    },
    value: { type: L3Schema, required: true },
    note: { type: String, trim: true, maxlength: 500 },
  },
  baseOptions,
);

DictionaryTermSchema.index({ group: 1, key: 1 }, { unique: true });

export type DictionaryTermAttrs = InferSchemaType<typeof DictionaryTermSchema>;

export const DictionaryTerm: Model<DictionaryTermAttrs> =
  (models.DictionaryTerm as Model<DictionaryTermAttrs> | undefined) ??
  model<DictionaryTermAttrs>("DictionaryTerm", DictionaryTermSchema);

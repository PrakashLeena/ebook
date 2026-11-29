import { Schema } from "mongoose";

/** Options for every model: timestamps + reject unknown fields (docs/02-data-model.md). */
export const baseOptions = { timestamps: true, strict: "throw" } as const;

const requiredText = (lang: string) => ({
  type: String,
  required: [true, `${lang} text is required`] as [boolean, string],
  trim: true,
});

/** L3 sub-schema: { ta, en, si } all required. */
export const L3Schema = new Schema(
  { ta: requiredText("ta"), en: requiredText("en"), si: requiredText("si") },
  { _id: false, strict: "throw" },
);

/** Partial L3 (overrides, descriptions). */
export const PartialL3Schema = new Schema(
  { ta: { type: String, trim: true }, en: { type: String, trim: true }, si: { type: String, trim: true } },
  { _id: false, strict: "throw" },
);

/** Lowercase kebab-case ASCII slug (stable forever — it is a URL). */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugField = {
  type: String,
  required: true,
  trim: true,
  lowercase: true,
  maxlength: 200,
  match: [SLUG_RE, "slug must be lowercase kebab-case ASCII"] as [RegExp, string],
};

/** Integer ≥ min validator (money in cents, counters). Allows unset. */
export const intMin = (min: number) => ({
  validator: (v: number | null | undefined) => v == null || (Number.isInteger(v) && v >= min),
  message: `must be an integer ≥ ${min}`,
});

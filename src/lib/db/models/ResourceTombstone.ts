import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { LANGS } from "@/shared/i18n/locales";

/**
 * A hard-deleted resource (docs/18 S1): its old URLs answer 410 Gone (not 404) so search engines
 * drop them. Kept forever (tiny). A new resource that takes the same slug brings the URL back —
 * live resources always win over tombstones (src/lib/seo/gone.ts).
 */
const ResourceTombstoneSchema = new Schema(
  {
    resourceId: { type: Schema.Types.ObjectId, required: true },
    slug: { type: String, required: true, trim: true, maxlength: 200 },
    previousSlugs: { type: [String], default: undefined },
    medium: { type: String, enum: LANGS, required: true },
    title: { type: String, maxlength: 300 },
    deletedAt: { type: Date, required: true, default: () => new Date() },
    deletedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { strict: "throw" },
);

ResourceTombstoneSchema.index({ resourceId: 1 }, { unique: true });
ResourceTombstoneSchema.index({ slug: 1 });

export type ResourceTombstoneAttrs = InferSchemaType<typeof ResourceTombstoneSchema>;

export const ResourceTombstone: Model<ResourceTombstoneAttrs> =
  (models.ResourceTombstone as Model<ResourceTombstoneAttrs> | undefined) ??
  model<ResourceTombstoneAttrs>("ResourceTombstone", ResourceTombstoneSchema);

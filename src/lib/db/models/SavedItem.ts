import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions } from "./shared";

/** A student's saved item (docs/13 B5). Saving is allowed only for items they can open. */
const SavedItemSchema = new Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
  },
  baseOptions,
);

SavedItemSchema.index({ userId: 1, resourceId: 1 }, { unique: true });
SavedItemSchema.index({ userId: 1, createdAt: -1 });

export type SavedItemAttrs = InferSchemaType<typeof SavedItemSchema>;

export const SavedItem: Model<SavedItemAttrs> =
  (models.SavedItem as Model<SavedItemAttrs> | undefined) ?? model<SavedItemAttrs>("SavedItem", SavedItemSchema);

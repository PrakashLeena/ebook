import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { DOWNLOAD_KINDS } from "@/shared/i18n/locales";

/** Analytics + abuse detection. Auto-deleted after 180 days. */
export const DOWNLOAD_EVENT_TTL_SECONDS = 180 * 24 * 60 * 60;

const DownloadEventSchema = new Schema(
  {
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    orderId: { type: String, maxlength: 32 }, // paid downloads only
    ipHash: { type: String, required: true, maxlength: 64 },
    kind: { type: String, enum: DOWNLOAD_KINDS, required: true },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { strict: "throw" },
);

DownloadEventSchema.index({ at: 1 }, { expireAfterSeconds: DOWNLOAD_EVENT_TTL_SECONDS });
DownloadEventSchema.index({ resourceId: 1, at: -1 });
DownloadEventSchema.index({ ipHash: 1, at: -1 });

export type DownloadEventAttrs = InferSchemaType<typeof DownloadEventSchema>;

export const DownloadEvent: Model<DownloadEventAttrs> =
  (models.DownloadEvent as Model<DownloadEventAttrs> | undefined) ??
  model<DownloadEventAttrs>("DownloadEvent", DownloadEventSchema);

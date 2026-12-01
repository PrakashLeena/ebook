import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * A student's access to one purchased resource. Kept per order for refunds and auditability.
 */
const EntitlementSchema = new Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    orderId: { type: String, required: true }, // Order.orderId ("EB-…")
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    lastReadPage: { type: Number, default: 1, validate: intMin(1) },
    downloadsUsed: { type: Number, default: 0, validate: intMin(0) },
    revoked: { type: Boolean, default: false },
  },
  baseOptions,
);

EntitlementSchema.index({ orderId: 1 }, { unique: true });
EntitlementSchema.index({ resourceId: 1 });
EntitlementSchema.index({ userId: 1, revoked: 1, updatedAt: -1 });

export type EntitlementAttrs = InferSchemaType<typeof EntitlementSchema>;

export const Entitlement: Model<EntitlementAttrs> =
  (models.Entitlement as Model<EntitlementAttrs> | undefined) ??
  model<EntitlementAttrs>("Entitlement", EntitlementSchema);

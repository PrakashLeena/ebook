import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * A student's access to one purchased resource: one row per (userId, resourceId). `orderId` is the
 * order that currently backs it (refunds / revokes look it up by orderId); grants upsert on
 * (userId, resourceId) — see src/lib/payments/entitlements.ts.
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
// One entitlement per student per item (docs/02 §1.7): a re-buy re-activates this row with the new orderId.
EntitlementSchema.index({ userId: 1, resourceId: 1 }, { unique: true });
EntitlementSchema.index({ resourceId: 1 });
EntitlementSchema.index({ userId: 1, revoked: 1, updatedAt: -1 });

export type EntitlementAttrs = InferSchemaType<typeof EntitlementSchema>;

export const Entitlement: Model<EntitlementAttrs> =
  (models.Entitlement as Model<EntitlementAttrs> | undefined) ??
  model<EntitlementAttrs>("Entitlement", EntitlementSchema);

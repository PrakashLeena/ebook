import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * Fast "does this user own this resource?" lookup.
 * Created only by /api/payhere/notify (or an audited admin grant). Revoked on chargeback/refund.
 */
const EntitlementSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    orderId: { type: String, required: true }, // Order.orderId ("EB-…") or "admin-grant:<id>"
    downloadsUsed: { type: Number, default: 0, validate: intMin(0) },
    revoked: { type: Boolean, default: false },
  },
  baseOptions,
);

EntitlementSchema.index({ userId: 1, resourceId: 1 }, { unique: true });
EntitlementSchema.index({ orderId: 1 });

export type EntitlementAttrs = InferSchemaType<typeof EntitlementSchema>;

export const Entitlement: Model<EntitlementAttrs> =
  (models.Entitlement as Model<EntitlementAttrs> | undefined) ??
  model<EntitlementAttrs>("Entitlement", EntitlementSchema);

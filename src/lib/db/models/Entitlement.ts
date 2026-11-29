import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { baseOptions, intMin } from "./shared";

/**
 * Access for ONE order (guest checkout — there are no user accounts). Keyed by orderId.
 * Created only by /api/payhere/notify; revoked on chargeback/refund/admin revoke; an audited
 * admin grant restores it (and resets the counter).
 */
const EntitlementSchema = new Schema(
  {
    orderId: { type: String, required: true }, // Order.orderId ("EB-…")
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    downloadsUsed: { type: Number, default: 0, validate: intMin(0) },
    revoked: { type: Boolean, default: false },
  },
  baseOptions,
);

EntitlementSchema.index({ orderId: 1 }, { unique: true });
EntitlementSchema.index({ resourceId: 1 });

export type EntitlementAttrs = InferSchemaType<typeof EntitlementSchema>;

export const Entitlement: Model<EntitlementAttrs> =
  (models.Entitlement as Model<EntitlementAttrs> | undefined) ??
  model<EntitlementAttrs>("Entitlement", EntitlementSchema);

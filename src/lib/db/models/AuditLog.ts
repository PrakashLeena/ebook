import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

/** Known actions; any other "noun.verb" string is accepted so new actions need no migration. */
export const AUDIT_ACTIONS = [
  "resource.create",
  "resource.update",
  "resource.publish",
  "resource.archive",
  "resource.delete",
  "price.change",
  "order.paid",
  "order.refund",
  "order.revoke",
  "entitlement.grant",
  "user.role",
  "user.ban",
  "dictionary.update",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number] | `${string}.${string}`;

const AuditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User" }, // unset for system (webhook) actions
    action: {
      type: String,
      required: true,
      maxlength: 64,
      match: [/^[a-z]+(?:\.[a-z-]+)+$/, "action must look like noun.verb"],
    },
    targetType: { type: String, required: true, maxlength: 40 },
    targetId: { type: String, required: true, maxlength: 64 },
    // before/after are arbitrary snapshots of the changed fields.
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    ip: { type: String, maxlength: 64 }, // hashed
    ua: { type: String, maxlength: 300 },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { strict: "throw" }, // `at` is the timestamp; no TTL (keep forever)
);

AuditLogSchema.index({ at: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1, at: -1 });

export type AuditLogAttrs = InferSchemaType<typeof AuditLogSchema>;

export const AuditLog: Model<AuditLogAttrs> =
  (models.AuditLog as Model<AuditLogAttrs> | undefined) ?? model<AuditLogAttrs>("AuditLog", AuditLogSchema);

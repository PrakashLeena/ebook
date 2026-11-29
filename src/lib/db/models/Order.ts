import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

import { LANGS, ORDER_STATUSES } from "@/lib/i18n/locales";

import { MIN_PRICE_CENTS } from "./Resource";
import { baseOptions, intMin, L3Schema } from "./shared";

/** PENDING orders expire after 2 h (read as CANCELLED via effectiveStatus(); persisted by the daily cron — not TTL-deleted, to keep notifyLog). */
export const ORDER_TTL_MS = 2 * 60 * 60 * 1000;

/** "EB-" + nanoid(16) — public, unguessable, sent to PayHere as order_id. */
export const ORDER_ID_RE = /^EB-[A-Za-z0-9_-]{16}$/;

const OrderItemSchema = new Schema(
  {
    resourceId: { type: Schema.Types.ObjectId, ref: "Resource", required: true },
    titleSnapshot: { type: L3Schema, required: true },
    priceCents: { type: Number, required: true, validate: intMin(MIN_PRICE_CENTS) },
  },
  { _id: false, strict: "throw" },
);

const PayhereSchema = new Schema(
  {
    paymentId: { type: String, trim: true, maxlength: 64 },
    method: { type: String, trim: true, maxlength: 32 },
    statusCode: { type: Number },
    statusMessage: { type: String, trim: true, maxlength: 500 },
    cardNoMasked: { type: String, trim: true, maxlength: 32 },
    receivedAt: { type: Date },
  },
  { _id: false, strict: "throw" },
);

/** Guest buyer (no accounts). Sent to PayHere and used for the emailed link + watermark. */
const BuyerSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 50 },
    lastName: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
  },
  { _id: false, strict: "throw" },
);

const SHA256_HEX = [/^[a-f0-9]{64}$/, "must be a sha256 hex digest"] as [RegExp, string];

const NotifyLogSchema = new Schema(
  {
    at: { type: Date, required: true, default: () => new Date() },
    statusCode: { type: Number },
    sigValid: { type: Boolean, required: true },
    ip: { type: String, maxlength: 64 }, // hashed IP
  },
  { _id: false, strict: "throw" },
);

const OrderSchema = new Schema(
  {
    orderId: { type: String, required: true, match: [ORDER_ID_RE, "invalid orderId"] },
    buyer: { type: BuyerSchema, required: true },
    // sha256 of the 32-byte checkout nonce kept in the buyer's HttpOnly cookie (return page binding).
    checkoutNonceHash: { type: String, required: true, match: SHA256_HEX },
    // sha256 of the 32-byte download token (set on PAID, rotated by resend-link). The token itself is never stored.
    downloadTokenHash: { type: String, match: SHA256_HEX },
    downloadTokenIssuedAt: { type: Date },
    // AES-GCM sealed copy of the current token for the ONE return-page reveal; $unset when shown.
    returnLinkSealed: { type: String, maxlength: 200 },
    items: {
      type: [OrderItemSchema],
      // v1: exactly one item (buy-now)
      validate: { validator: (v: unknown[]) => v.length === 1, message: "orders have exactly one item (v1)" },
    },
    amountCents: { type: Number, required: true, validate: intMin(MIN_PRICE_CENTS) },
    currency: { type: String, enum: ["LKR"], default: "LKR", required: true },
    status: { type: String, enum: ORDER_STATUSES, default: "PENDING", required: true },
    statusNote: { type: String, trim: true, maxlength: 200 }, // e.g. "expired", "refunded by admin"
    lang: { type: String, enum: LANGS }, // buyer's UI language (return URL, receipt email)
    payhere: { type: PayhereSchema },
    notifyLog: { type: [NotifyLogSchema], default: [] }, // append-only
    paidAt: { type: Date },
    expiresAt: { type: Date, required: true, default: () => new Date(Date.now() + ORDER_TTL_MS) },
  },
  baseOptions,
);

OrderSchema.pre("validate", function () {
  const sum = this.items.reduce((total, item) => total + item.priceCents, 0);
  if (sum !== this.amountCents) this.invalidate("amountCents", "amountCents must equal the sum of item prices");
  if (this.status === "PAID" && !this.paidAt) this.invalidate("paidAt", "PAID orders need paidAt");
});

OrderSchema.index({ orderId: 1 }, { unique: true });
OrderSchema.index({ "buyer.email": 1, createdAt: -1 }); // admin search
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ status: 1, expiresAt: 1 }); // expiry cron

export type OrderAttrs = InferSchemaType<typeof OrderSchema>;

export const Order: Model<OrderAttrs> =
  (models.Order as Model<OrderAttrs> | undefined) ?? model<OrderAttrs>("Order", OrderSchema);

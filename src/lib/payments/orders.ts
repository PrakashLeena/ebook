import "server-only";

import { Types } from "mongoose";
import { nanoid } from "nanoid";

import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, ORDER_TTL_MS, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env";
import type { L3, Lang, OrderStatus } from "@/shared/i18n/locales";
import { payhereCheckoutUrl, payhereMerchant } from "@/lib/payhere/config";
import { decideNotify, evaluateNotify, type NotifyChecks } from "@/lib/payhere/decide";
import { checkoutHash, formatAmount } from "@/lib/payhere/hash";
import { maskCard, type NotifyPayload } from "@/lib/payhere/verify";
import { audit } from "@/lib/security/audit";

import { grantEntitlement, ownsActiveEntitlement } from "./entitlements";
import type { BuyerInput } from "@/lib/validation/checkout.schema";
import { SITE_NAME } from "@/shared/brand";


const oid = (id: string) => new Types.ObjectId(id);
const l3 = (v: { ta?: string | null; en?: string | null; si?: string | null } | null | undefined): L3 => ({
  ta: v?.ta ?? "",
  en: v?.en ?? "",
  si: v?.si ?? "",
});

export class CheckoutError extends Error {
  constructor(
    public readonly status: 404 | 409,
    public readonly reason: "not-for-sale" | "already-owned",
  ) {
    super(reason);
  }
}

/** Key for sealing the one-time return-page copy of the download token (AUTH_SECRET in production). */
// ── Checkout (guest) ────────────────────────────────────────────────────────────────────────

/**
 * Create a PENDING order for a verified student. Price and resource data come from the database.
 */
export async function createStudentOrder(userId: string, buyer: BuyerInput, resourceId: string, lang: Lang) {
  await connectDb();
  const resource = await Resource.findOne(
    { _id: oid(resourceId), status: "published", isPaid: true, pagesReady: true },
    { title: 1, customTitle: 1, priceCents: 1 },
  ).lean();
  if (!resource || !resource.priceCents) throw new CheckoutError(404, "not-for-sale");
  // Already owned (active, not revoked/refunded) → 409. A refunded item can be bought again.
  if (await ownsActiveEntitlement(userId, resource._id)) throw new CheckoutError(409, "already-owned");

  const title = resource.customTitle?.en ? { ...l3(resource.title), ...l3(resource.customTitle) } : l3(resource.title);
  const order = await Order.create({
    orderId: `EB-${nanoid(16)}`,
    userId,
    buyer,
    items: [{ resourceId: resource._id, titleSnapshot: title, priceCents: resource.priceCents }],
    amountCents: resource.priceCents,
    currency: "LKR",
    status: "PENDING",
    lang,
    expiresAt: new Date(Date.now() + ORDER_TTL_MS),
  });
  return { order };
}

type Buyer = { firstName: string; lastName: string; email: string; phone: string };

/** Server-made PayHere form (the hash is never computed in the browser). */
export function payhereFields(
  order: { orderId: string; amountCents: number; currency: string; buyer: Buyer; items: { titleSnapshot: { en?: string | null } }[] },
  lang: Lang,
) {
  const { merchantId, secret } = payhereMerchant();
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  return {
    action: payhereCheckoutUrl(),
    fields: {
      merchant_id: merchantId,
      return_url: `${site}/${lang}/payment/return?order_id=${order.orderId}`,
      cancel_url: `${site}/${lang}/payment/cancel?order_id=${order.orderId}`,
      notify_url: `${site}/api/payhere/notify`,
      order_id: order.orderId,
      items: (order.items[0]?.titleSnapshot.en ?? SITE_NAME).slice(0, 100),
      currency: order.currency,
      amount: formatAmount(order.amountCents),
      first_name: order.buyer.firstName,
      last_name: order.buyer.lastName,
      email: order.buyer.email,
      phone: order.buyer.phone,
      address: "N/A",
      city: "Colombo",
      country: "Sri Lanka",
      hash: checkoutHash(merchantId, order.orderId, order.amountCents, order.currency, secret),
    } satisfies Record<string, string>,
  };
}

// ── Notify (PayHere → us) ───────────────────────────────────────────────────────────────────

export type NotifyOutcome = {
  found: boolean;
  checks?: NotifyChecks;
  action: string;
  orderId: string;
  paidNow?: { userId: string };
};

/**
 * Apply one notify call: append to notifyLog (always), then — only if authentic — change status.
 * PAID + user entitlement happen in ONE transaction and are idempotent:
 *   - the order update only matches while status != PAID (a retry changes nothing, no new token)
 *   - the Entitlement is an upsert on the unique (userId, resourceId) index (grantEntitlement).
 */
export async function applyNotify(p: NotifyPayload, ipHash: string): Promise<NotifyOutcome> {
  const conn = await connectDb();
  const order = await Order.findOne({ orderId: p.order_id });
  if (!order) return { found: false, action: "unknown order", orderId: p.order_id };

  const checks = evaluateNotify(p, order, payhereMerchant());
  const statusCode = Number(p.status_code);
  await Order.updateOne(
    { _id: order._id },
    { $push: { notifyLog: { at: new Date(), statusCode, sigValid: checks.sigValid, ip: ipHash } } },
  );

  const decision = decideNotify(order.status, p.status_code, checks);
  const payhere = {
    paymentId: p.payment_id || undefined,
    method: p.method || undefined,
    statusCode,
    statusMessage: p.status_message?.slice(0, 500) || undefined,
    cardNoMasked: maskCard(p.card_no),
    receivedAt: new Date(),
  };
  const resourceId = order.items[0].resourceId;

  if (decision.action === "pay") {
    const session = await conn.startSession();
    let paidNow = false;
    let duplicateOf: string | undefined;
    try {
      await session.withTransaction(async () => {
        const now = new Date();
        const res = await Order.updateOne(
          { _id: order._id, status: trusted({ $nin: ["PAID", "REFUNDED", "CHARGEDBACK"] as OrderStatus[] }) },
          {
            $set: {
              status: "PAID",
              paidAt: now,
              payhere,
            },
            $unset: { statusNote: 1 },
          },
          { session },
        );
        if (res.modifiedCount === 0) return; // a concurrent retry got here first
        if (order.userId) {
          const granted = await grantEntitlement({ userId: order.userId, resourceId, orderId: order.orderId }, session);
          if (granted.status === "owned-by-other-order") duplicateOf = granted.orderId;
        }
        paidNow = true;
      });
    } finally {
      await session.endSession();
    }
    if (paidNow) {
      // Two orders for one item paid in a race: the student keeps the existing access; flag it for a refund.
      if (duplicateOf) await audit({ action: "order.duplicate-paid", targetType: "order", targetId: order.orderId, after: { activeOrderId: duplicateOf, resourceId: String(resourceId) }, ipHash });
      await audit({ action: "order.paid", targetType: "order", targetId: order.orderId, after: { amountCents: order.amountCents, resourceId: String(resourceId) }, ipHash });
      return { found: true, checks, action: "paid", orderId: order.orderId, paidNow: order.userId ? { userId: order.userId } : undefined };
    }
    return { found: true, checks, action: "already paid", orderId: order.orderId };
  }

  if (decision.action === "set") {
    await Order.updateOne({ _id: order._id, status: "PENDING" }, { $set: { status: decision.status, payhere } });
    return { found: true, checks, action: decision.status.toLowerCase(), orderId: order.orderId };
  }

  if (decision.action === "chargeback") {
    await Order.updateOne(
      { _id: order._id, status: "PAID" },
      { $set: { status: "CHARGEDBACK", payhere, statusNote: "chargeback" } },
    );
    await Entitlement.updateOne({ orderId: order.orderId }, { $set: { revoked: true } });
    await audit({ action: "order.chargeback", targetType: "order", targetId: order.orderId, after: { revoked: true }, ipHash });
    return { found: true, checks, action: "chargedback", orderId: order.orderId };
  }

  return { found: true, checks, action: decision.reason, orderId: order.orderId };
}

// ── Return page: one-time reveal (the caller MUST have verified the checkout cookie) ───────

/**
 * Atomically take (and delete) the sealed copy of the token. The first caller gets the link;
 * every later call gets null — the buyer then uses the emailed link.
 */
// ── Cron: expire stale PENDING orders ───────────────────────────────────────────────────────

/**
 * Daily housekeeping: persist CANCELLED ("expired") for PENDING orders past expiresAt. Reads do not
 * wait for this — they use effectiveStatus() (src/lib/payments/expiry.ts). A late PAID notify still wins.
 */
export async function expirePendingOrders(now = new Date()) {
  await connectDb();
  const res = await Order.updateMany(
    { status: "PENDING", expiresAt: trusted({ $lt: now }) },
    { $set: { status: "CANCELLED", statusNote: "expired" } },
  );
  if (res.modifiedCount > 0) {
    await audit({ action: "order.expire", targetType: "order", targetId: "cron", after: { expired: res.modifiedCount } });
  }
  return { expired: res.modifiedCount };
}

// ── Admin: refund / revoke / grant — all per order ──────────────────────────────────────────

type Actor = { id: string; ipHash?: string; ua?: string | null };
type AdminResult = { ok: true; message: string } | { ok: false; status: 400 | 404 | 409; error: string };

const auditBase = (orderId: string, actor: Actor) => ({ actorId: actor.id, targetType: "order", targetId: orderId, ipHash: actor.ipHash, ua: actor.ua });

/** Refund (the money itself is refunded in the PayHere dashboard): order → REFUNDED, access revoked. */
export async function refundOrder(orderId: string, actor: Actor): Promise<AdminResult> {
  await connectDb();
  const res = await Order.updateOne(
    { orderId, status: "PAID" },
    { $set: { status: "REFUNDED", statusNote: "refunded by admin" } },
  );
  if (res.matchedCount === 0) return notPaid(orderId);
  const ent = await Entitlement.updateOne({ orderId }, { $set: { revoked: true } });
  await audit({ ...auditBase(orderId, actor), action: "order.refund", before: { status: "PAID" }, after: { status: "REFUNDED", revoked: ent.modifiedCount > 0 } });
  return { ok: true, message: "Marked REFUNDED and access revoked. Refund the money in the PayHere dashboard." };
}

/** Remove access without refunding (abuse). Grant restores it. */
export async function revokeOrderAccess(orderId: string, actor: Actor): Promise<AdminResult> {
  await connectDb();
  const res = await Entitlement.updateOne({ orderId, revoked: false }, { $set: { revoked: true } });
  if (res.matchedCount === 0) return { ok: false, status: 404, error: "No active access for this order" };
  await audit({ ...auditBase(orderId, actor), action: "order.revoke", after: { revoked: true } });
  return { ok: true, message: "Access revoked. Existing links now return 403." };
}

/** Restore access for a PAID order (audited). */
export async function grantOrderAccess(orderId: string, actor: Actor): Promise<AdminResult> {
  await connectDb();
  const order = await Order.findOne({ orderId }, { status: 1, items: 1, userId: 1 }).lean();
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  if (order.status !== "PAID") return notPaid(orderId, order.status);
  if (!order.userId) return { ok: false, status: 409, error: "Link this order to a student account before granting access" };
  const resourceId = order.items[0].resourceId;
  const before = await Entitlement.findOne({ userId: order.userId, resourceId }).lean();
  const granted = await grantEntitlement({ userId: order.userId, resourceId, orderId, restoreSameOrder: true });
  if (granted.status === "owned-by-other-order") {
    return { ok: false, status: 409, error: `The student already has active access to this item through order ${granted.orderId}` };
  }
  await audit({
    ...auditBase(orderId, actor),
    action: "entitlement.grant",
    before: before ? { revoked: before.revoked, downloadsUsed: before.downloadsUsed } : null,
    after: { revoked: false, downloadsUsed: 0 },
  });
  return { ok: true, message: "Access restored and download counter reset." };
}

/** Rotate the token and email a fresh link to the buyer (audited). */
function notPaid(orderId: string, status?: string): AdminResult {
  return { ok: false, status: status ? 400 : 404, error: status ? `Only PAID orders (this one is ${status})` : `Order ${orderId} is not PAID or not found` };
}

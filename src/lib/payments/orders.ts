import "server-only";

import { Types } from "mongoose";
import { nanoid } from "nanoid";

import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, ORDER_TTL_MS, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env";
import type { L3, Lang, OrderStatus } from "@/lib/i18n/locales";
import { activePendingFilter } from "@/lib/payments/expiry";
import { payhereCheckoutUrl, payhereMerchant } from "@/lib/payhere/config";
import { decideNotify, evaluateNotify, type NotifyChecks } from "@/lib/payhere/decide";
import { checkoutHash, formatAmount } from "@/lib/payhere/hash";
import { maskCard, type NotifyPayload } from "@/lib/payhere/verify";
import { audit } from "@/lib/security/audit";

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

// ── Checkout ────────────────────────────────────────────────────────────────────────────────

/**
 * Reuse the user's PENDING, unexpired order for this resource, or create one.
 * The price ALWAYS comes from the database (docs/05-payments.md §4.1) — never from the client.
 */
export async function createOrReuseOrder(userId: string, resourceId: string, lang: Lang) {
  await connectDb();
  const resource = await Resource.findOne(
    { _id: oid(resourceId), status: "published", isPaid: true },
    { title: 1, customTitle: 1, priceCents: 1 },
  ).lean();
  if (!resource || !resource.priceCents) throw new CheckoutError(404, "not-for-sale");

  const owned = await Entitlement.exists({ userId: oid(userId), resourceId: resource._id, revoked: false });
  if (owned) throw new CheckoutError(409, "already-owned");

  const title = resource.customTitle?.en ? { ...l3(resource.title), ...l3(resource.customTitle) } : l3(resource.title);
  const existing = await Order.findOne({
    userId: oid(userId),
    ...activePendingFilter(),
    "items.resourceId": resource._id,
    amountCents: resource.priceCents, // a price change makes a fresh order
  });
  if (existing) {
    if (existing.lang !== lang) {
      existing.lang = lang;
      await existing.save();
    }
    return { order: existing, title };
  }

  const order = await Order.create({
    orderId: `EB-${nanoid(16)}`,
    userId: oid(userId),
    items: [{ resourceId: resource._id, titleSnapshot: title, priceCents: resource.priceCents }],
    amountCents: resource.priceCents,
    currency: "LKR",
    status: "PENDING",
    lang,
    expiresAt: new Date(Date.now() + ORDER_TTL_MS),
  });
  return { order, title };
}

/** Server-made PayHere form (the hash is never computed in the browser). */
export function payhereFields(
  order: { orderId: string; amountCents: number; currency: string; items: { titleSnapshot: { en?: string | null } }[] },
  user: { id: string; email: string; name?: string | null },
  lang: Lang,
) {
  const { merchantId, secret } = payhereMerchant();
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  const [first, ...rest] = (user.name?.trim() || user.email.split("@")[0]).split(/\s+/);
  return {
    action: payhereCheckoutUrl(),
    fields: {
      merchant_id: merchantId,
      return_url: `${site}/${lang}/payment/return?order_id=${order.orderId}`,
      cancel_url: `${site}/${lang}/payment/cancel?order_id=${order.orderId}`,
      notify_url: `${site}/api/payhere/notify`,
      order_id: order.orderId,
      items: (order.items[0]?.titleSnapshot.en ?? "e-book").slice(0, 100),
      currency: order.currency,
      amount: formatAmount(order.amountCents),
      first_name: first.slice(0, 50) || "Customer",
      last_name: rest.join(" ").slice(0, 50) || "-",
      email: user.email,
      phone: "0000000000",
      address: "N/A",
      city: "Colombo",
      country: "Sri Lanka",
      custom_1: user.id, // informational only — ownership always comes from order.userId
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
  paidNow?: { userId: string; resourceId: string };
};

/**
 * Apply one notify call: append to notifyLog (always), then — only if authentic — change
 * status. PAID + Entitlement happen in ONE transaction and are idempotent:
 *   - the order update only matches while status != PAID (a retry changes nothing)
 *   - the Entitlement is an upsert on the unique (userId, resourceId) index.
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
  const userId = order.userId;
  const resourceId = order.items[0].resourceId;

  if (decision.action === "pay") {
    const session = await conn.startSession();
    let paidNow = false;
    try {
      await session.withTransaction(async () => {
        const res = await Order.updateOne(
          { _id: order._id, status: trusted({ $nin: ["PAID", "REFUNDED", "CHARGEDBACK"] as OrderStatus[] }) },
          { $set: { status: "PAID", paidAt: new Date(), payhere }, $unset: { statusNote: 1 } },
          { session },
        );
        if (res.modifiedCount === 0) return; // a concurrent retry got here first
        await Entitlement.updateOne(
          { userId, resourceId },
          { $setOnInsert: { orderId: order.orderId, downloadsUsed: 0 }, $set: { revoked: false } },
          { upsert: true, session },
        );
        paidNow = true;
      });
    } finally {
      await session.endSession();
    }
    if (paidNow) {
      await audit({ action: "order.paid", targetType: "order", targetId: order.orderId, after: { amountCents: order.amountCents, resourceId: String(resourceId) }, ipHash });
      return { found: true, checks, action: "paid", orderId: order.orderId, paidNow: { userId: String(userId), resourceId: String(resourceId) } };
    }
    return { found: true, checks, action: "already paid", orderId: order.orderId };
  }

  if (decision.action === "set") {
    await Order.updateOne({ _id: order._id, status: "PENDING" }, { $set: { status: decision.status, payhere } });
    return { found: true, checks, action: decision.status.toLowerCase(), orderId: order.orderId };
  }

  if (decision.action === "chargeback") {
    await Order.updateOne({ _id: order._id, status: "PAID" }, { $set: { status: "CHARGEDBACK", payhere, statusNote: "chargeback" } });
    await Entitlement.updateOne({ userId, resourceId, orderId: order.orderId }, { $set: { revoked: true } });
    await audit({ action: "order.chargeback", targetType: "order", targetId: order.orderId, after: { revoked: true }, ipHash });
    return { found: true, checks, action: "chargedback", orderId: order.orderId };
  }

  return { found: true, checks, action: decision.reason, orderId: order.orderId };
}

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

// ── Admin: refund / revoke / grant ──────────────────────────────────────────────────────────

type Actor = { id: string; ipHash?: string; ua?: string | null };

/** Refund (PayHere refund is done in the PayHere dashboard): order → REFUNDED, access revoked. */
export async function refundOrder(orderId: string, actor: Actor) {
  await connectDb();
  const order = await Order.findOne({ orderId });
  if (!order) return { ok: false as const, status: 404, error: "Order not found" };
  if (order.status !== "PAID") return { ok: false as const, status: 400, error: `Only PAID orders can be refunded (this one is ${order.status})` };
  order.status = "REFUNDED";
  order.statusNote = "refunded by admin";
  await order.save();
  const ent = await Entitlement.updateOne({ userId: order.userId, resourceId: order.items[0].resourceId }, { $set: { revoked: true } });
  await audit({ actorId: actor.id, action: "order.refund", targetType: "order", targetId: orderId, before: { status: "PAID" }, after: { status: "REFUNDED", revoked: ent.modifiedCount > 0 }, ipHash: actor.ipHash, ua: actor.ua });
  return { ok: true as const };
}

/** Remove access without refunding (abuse). Grant restores it. */
export async function revokeEntitlement(userId: string, resourceId: string, actor: Actor) {
  await connectDb();
  const res = await Entitlement.updateOne({ userId: oid(userId), resourceId: oid(resourceId), revoked: false }, { $set: { revoked: true } });
  if (res.matchedCount === 0) return { ok: false as const, status: 404, error: "No active entitlement" };
  await audit({ actorId: actor.id, action: "entitlement.revoke", targetType: "entitlement", targetId: `${userId}:${resourceId}`, after: { revoked: true }, ipHash: actor.ipHash, ua: actor.ua });
  return { ok: true as const };
}

/** Give (or restore) access for free — audited. Downloads counter restarts. */
export async function grantEntitlement(userId: string, resourceId: string, actor: Actor) {
  await connectDb();
  const resource = await Resource.exists({ _id: oid(resourceId), isPaid: true });
  if (!resource) return { ok: false as const, status: 404, error: "Paid resource not found" };
  const before = await Entitlement.findOne({ userId: oid(userId), resourceId: oid(resourceId) }).lean();
  const grantId = `admin-grant-${Date.now().toString(36)}`;
  await Entitlement.updateOne(
    { userId: oid(userId), resourceId: oid(resourceId) },
    { $set: { revoked: false, downloadsUsed: 0, orderId: before?.orderId ?? grantId }, $setOnInsert: {} },
    { upsert: true },
  );
  await audit({
    actorId: actor.id,
    action: "entitlement.grant",
    targetType: "entitlement",
    targetId: `${userId}:${resourceId}`,
    before: before ? { revoked: before.revoked, downloadsUsed: before.downloadsUsed } : null,
    after: { revoked: false, downloadsUsed: 0 },
    ipHash: actor.ipHash,
    ua: actor.ua,
  });
  return { ok: true as const };
}

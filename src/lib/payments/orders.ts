import "server-only";

import { Types } from "mongoose";
import { nanoid } from "nanoid";

import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, ORDER_TTL_MS, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv, serverEnv } from "@/lib/env";
import type { L3, Lang, OrderStatus } from "@/lib/i18n/locales";
import { payhereCheckoutUrl, payhereMerchant } from "@/lib/payhere/config";
import { decideNotify, evaluateNotify, type NotifyChecks } from "@/lib/payhere/decide";
import { checkoutHash, formatAmount } from "@/lib/payhere/hash";
import { maskCard, type NotifyPayload } from "@/lib/payhere/verify";
import { allowDevFallbacks } from "@/lib/runtime";
import { audit } from "@/lib/security/audit";
import type { BuyerInput } from "@/lib/validation/checkout.schema";

import { hashSecret, newSecret, sealToken, unsealToken } from "./tokens";

const oid = (id: string) => new Types.ObjectId(id);
const l3 = (v: { ta?: string | null; en?: string | null; si?: string | null } | null | undefined): L3 => ({
  ta: v?.ta ?? "",
  en: v?.en ?? "",
  si: v?.si ?? "",
});

export class CheckoutError extends Error {
  constructor(
    public readonly status: 404,
    public readonly reason: "not-for-sale",
  ) {
    super(reason);
  }
}

/** Key for sealing the one-time return-page copy of the download token (AUTH_SECRET in production). */
function sealSecret(): string {
  const secret = serverEnv().AUTH_SECRET;
  if (secret) return secret;
  if (!allowDevFallbacks()) throw new Error("AUTH_SECRET is required");
  return "dev-only-return-link-key";
}

/** The public page an emailed link opens (it shows a Download button; GETs never spend a download). */
export function downloadPageUrl(lang: Lang, orderId: string, token: string): string {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  return `${site}/${lang}/download/${orderId}?t=${token}`;
}

// ── Checkout (guest) ────────────────────────────────────────────────────────────────────────

/**
 * Create a PENDING order for a guest buyer. The price ALWAYS comes from the database
 * (docs/05-payments.md §4.1). Returns the checkout nonce for the HttpOnly cookie — only its
 * hash is stored. Every checkout is a fresh order (no accounts to reuse one by).
 */
export async function createGuestOrder(buyer: BuyerInput, resourceId: string, lang: Lang) {
  await connectDb();
  const resource = await Resource.findOne(
    { _id: oid(resourceId), status: "published", isPaid: true },
    { title: 1, customTitle: 1, priceCents: 1 },
  ).lean();
  if (!resource || !resource.priceCents) throw new CheckoutError(404, "not-for-sale");

  const title = resource.customTitle?.en ? { ...l3(resource.title), ...l3(resource.customTitle) } : l3(resource.title);
  const nonce = newSecret();
  const order = await Order.create({
    orderId: `EB-${nanoid(16)}`,
    buyer,
    checkoutNonceHash: hashSecret(nonce),
    items: [{ resourceId: resource._id, titleSnapshot: title, priceCents: resource.priceCents }],
    amountCents: resource.priceCents,
    currency: "LKR",
    status: "PENDING",
    lang,
    expiresAt: new Date(Date.now() + ORDER_TTL_MS),
  });
  return { order, nonce };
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
      items: (order.items[0]?.titleSnapshot.en ?? "e-book").slice(0, 100),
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
  /** Only on the call that actually flipped the order to PAID: the plaintext token to email (never stored). */
  paidNow?: { token: string };
};

/**
 * Apply one notify call: append to notifyLog (always), then — only if authentic — change status.
 * PAID + download token hash + Entitlement happen in ONE transaction and are idempotent:
 *   - the order update only matches while status != PAID (a retry changes nothing, no new token)
 *   - the Entitlement is an upsert on the unique orderId index.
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
    const token = newSecret();
    const session = await conn.startSession();
    let paidNow = false;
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
              downloadTokenHash: hashSecret(token),
              downloadTokenIssuedAt: now,
              returnLinkSealed: sealToken(token, order.orderId, sealSecret()),
            },
            $unset: { statusNote: 1 },
          },
          { session },
        );
        if (res.modifiedCount === 0) return; // a concurrent retry got here first
        await Entitlement.updateOne(
          { orderId: order.orderId },
          { $setOnInsert: { resourceId, downloadsUsed: 0 }, $set: { revoked: false } },
          { upsert: true, session },
        );
        paidNow = true;
      });
    } finally {
      await session.endSession();
    }
    if (paidNow) {
      await audit({ action: "order.paid", targetType: "order", targetId: order.orderId, after: { amountCents: order.amountCents, resourceId: String(resourceId) }, ipHash });
      return { found: true, checks, action: "paid", orderId: order.orderId, paidNow: { token } };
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
      { $set: { status: "CHARGEDBACK", payhere, statusNote: "chargeback" }, $unset: { returnLinkSealed: 1 } },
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
export async function takeReturnLink(orderId: string, lang: Lang): Promise<string | null> {
  await connectDb();
  const before = await Order.findOneAndUpdate(
    { orderId, status: "PAID", returnLinkSealed: trusted({ $exists: true }) },
    { $unset: { returnLinkSealed: 1 } },
    { projection: { returnLinkSealed: 1 } },
  ).lean();
  const token = unsealToken(before?.returnLinkSealed, orderId, sealSecret());
  return token ? downloadPageUrl(lang, orderId, token) : null;
}

// ── Token rotation (resend-link page + admin) ───────────────────────────────────────────────

/**
 * Issue a NEW token for a PAID order with active access (old links stop working) and return it
 * (plaintext, to email). null when the order is not eligible. Also drops any unrevealed return copy.
 */
export async function rotateDownloadToken(orderId: string): Promise<string | null> {
  await connectDb();
  const active = await Entitlement.exists({ orderId, revoked: false });
  if (!active) return null;
  const token = newSecret();
  const res = await Order.updateOne(
    { orderId, status: "PAID" },
    { $set: { downloadTokenHash: hashSecret(token), downloadTokenIssuedAt: new Date() }, $unset: { returnLinkSealed: 1 } },
  );
  return res.modifiedCount === 1 ? token : null;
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

// ── Admin: refund / revoke / grant / resend-link — all per order ────────────────────────────

type Actor = { id: string; ipHash?: string; ua?: string | null };
type AdminResult = { ok: true; message: string } | { ok: false; status: 400 | 404 | 409; error: string };

const auditBase = (orderId: string, actor: Actor) => ({ actorId: actor.id, targetType: "order", targetId: orderId, ipHash: actor.ipHash, ua: actor.ua });

/** Refund (the money itself is refunded in the PayHere dashboard): order → REFUNDED, access revoked. */
export async function refundOrder(orderId: string, actor: Actor): Promise<AdminResult> {
  await connectDb();
  const res = await Order.updateOne(
    { orderId, status: "PAID" },
    { $set: { status: "REFUNDED", statusNote: "refunded by admin" }, $unset: { returnLinkSealed: 1 } },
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
  await Order.updateOne({ orderId }, { $unset: { returnLinkSealed: 1 } });
  await audit({ ...auditBase(orderId, actor), action: "order.revoke", after: { revoked: true } });
  return { ok: true, message: "Access revoked. Existing links now return 403." };
}

/** Restore access for a PAID order and reset its download counter (audited). Links keep their token. */
export async function grantOrderAccess(orderId: string, actor: Actor): Promise<AdminResult> {
  await connectDb();
  const order = await Order.findOne({ orderId }, { status: 1, items: 1 }).lean();
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  if (order.status !== "PAID") return notPaid(orderId, order.status);
  const before = await Entitlement.findOne({ orderId }).lean();
  await Entitlement.updateOne(
    { orderId },
    { $set: { revoked: false, downloadsUsed: 0 }, $setOnInsert: { resourceId: order.items[0].resourceId } },
    { upsert: true },
  );
  await audit({
    ...auditBase(orderId, actor),
    action: "entitlement.grant",
    before: before ? { revoked: before.revoked, downloadsUsed: before.downloadsUsed } : null,
    after: { revoked: false, downloadsUsed: 0 },
  });
  return { ok: true, message: "Access restored and download counter reset." };
}

/** Rotate the token and email a fresh link to the buyer (audited). */
export async function adminResendLink(orderId: string, actor: Actor): Promise<AdminResult & { token?: string; lang?: Lang }> {
  await connectDb();
  const order = await Order.findOne({ orderId }, { status: 1, lang: 1 }).lean();
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  if (order.status !== "PAID") return notPaid(orderId, order.status);
  const token = await rotateDownloadToken(orderId);
  if (!token) return { ok: false, status: 409, error: "Access is revoked — grant it first" };
  await audit({ ...auditBase(orderId, actor), action: "order.resend-link", after: { rotated: true } });
  return { ok: true, message: "New link emailed. Older links stop working.", token };
}

function notPaid(orderId: string, status?: string): AdminResult {
  return { ok: false, status: status ? 400 : 404, error: status ? `Only PAID orders (this one is ${status})` : `Order ${orderId} is not PAID or not found` };
}

import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { AuditLog, Entitlement, Order } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { grantEntitlement } from "@/lib/payments/entitlements";
import { effectiveStatusFilter } from "@/lib/payments/expiry";
import { audit } from "@/lib/security/audit";
import type { AdminOrderListQuery } from "@/lib/validation/checkout.schema";
import { buyerEmail, buyerPhone, orderIdSchema } from "@/lib/validation/checkout.schema";
import type { OrderStatus } from "@/shared/i18n/locales";

/**
 * Admin order operations (docs/19 T4). Every function is called from a route that already ran
 * requireAdmin (withAdmin) and Zod-parsed its input; every change is audited with before/after.
 */

type Actor = { id: string; ipHash?: string; ua?: string | null };
export type OrderAdminResult = { ok: true; message: string } | { ok: false; status: 400 | 404 | 409; error: string };

const base = (orderId: string, actor: Actor) => ({ actorId: actor.id, targetType: "order", targetId: orderId, ipHash: actor.ipHash, ua: actor.ua });
const DAY = 24 * 60 * 60 * 1000;

/** Statuses an order can be deleted from — never PAID / REFUNDED / CHARGEDBACK (accounting). */
export const DELETABLE: readonly OrderStatus[] = ["PENDING", "CANCELLED", "FAILED"];
/** Statuses an admin may mark as paid by hand (bank transfer, a PayHere notify that never arrived). */
export const MARKABLE: readonly OrderStatus[] = ["PENDING", "FAILED"];

// ── List filter (search / status / dates / item / sort) ─────────────────────────────────────

/** "EB-…" → order id; "@" → buyer email; digits → buyer phone. Everything Zod-parsed, never raw. */
function searchFilter(q: string | undefined): Record<string, string> {
  if (!q) return {};
  const id = orderIdSchema.safeParse(q);
  if (id.success) return { orderId: id.data };
  const email = buyerEmail.safeParse(q);
  if (email.success) return { "buyer.email": email.data };
  const phone = buyerPhone.safeParse(q);
  return phone.success ? { "buyer.phone": phone.data } : { orderId: "__no-match__" };
}

export const ORDER_SORTS = { new: { createdAt: -1 }, old: { createdAt: 1 }, "amount-desc": { amountCents: -1, createdAt: -1 }, "amount-asc": { amountCents: 1, createdAt: -1 } } as const;

/** Mongo filter for the list / CSV export, built only from Zod-parsed values. */
export function orderListFilter(f: AdminOrderListQuery, now = new Date()) {
  const created: Record<string, Date> = {};
  if (f.from) created.$gte = new Date(`${f.from}T00:00:00+05:30`); // dates are picked in Colombo time
  if (f.to) created.$lt = new Date(new Date(`${f.to}T00:00:00+05:30`).getTime() + DAY);
  return {
    ...effectiveStatusFilter(f.status, now),
    ...searchFilter(f.q),
    ...(f.from || f.to ? { createdAt: trusted(created) } : {}),
    ...(f.item ? { "items.resourceId": new Types.ObjectId(f.item) } : {}),
  } as Parameters<typeof Order.find>[0];
}

/** Items that appear in orders (for the "item" filter), most ordered first. */
export async function orderedItems(): Promise<{ id: string; title: string; orders: number }[]> {
  await connectDb();
  const rows = await Order.aggregate<{ _id: Types.ObjectId; title: string; orders: number }>([
    { $unwind: "$items" },
    { $group: { _id: "$items.resourceId", title: { $last: "$items.titleSnapshot.en" }, orders: { $sum: 1 } } },
    { $sort: { orders: -1 } },
    { $limit: 200 },
  ]);
  return rows.map((r) => ({ id: String(r._id), title: r.title ?? String(r._id), orders: r.orders }));
}

// ── Mark as paid (manual) — the one audited exception to "PAID only via notify" (CLAUDE.md rule 7) ──

export async function markOrderPaid(orderId: string, input: { paymentId: string; reason: string }, actor: Actor): Promise<OrderAdminResult & { paidUserId?: string }> {
  const conn = await connectDb();
  const order = await Order.findOne({ orderId }).lean();
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  if (!MARKABLE.includes(order.status)) return { ok: false, status: 409, error: `Only PENDING or FAILED orders can be marked paid (this one is ${order.status})` };
  const resourceId = order.items[0].resourceId;
  let changed = false;
  let duplicateOf: string | undefined;
  const session = await conn.startSession();
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      // Same guard as the notify path: only an order that is still PENDING/FAILED changes, once.
      const res = await Order.updateOne(
        { _id: order._id, status: trusted({ $in: [...MARKABLE] }) },
        {
          $set: {
            status: "PAID",
            paidAt: now,
            payhere: { paymentId: input.paymentId, method: "MANUAL", statusCode: 2, statusMessage: `manual: ${input.reason}`.slice(0, 500), receivedAt: now },
            statusNote: `marked paid by admin: ${input.reason}`.slice(0, 200),
          },
        },
        { session },
      );
      if (res.modifiedCount === 0) return;
      if (order.userId) {
        const granted = await grantEntitlement({ userId: order.userId, resourceId, orderId, restoreSameOrder: true }, session);
        if (granted.status === "owned-by-other-order") duplicateOf = granted.orderId;
      }
      changed = true;
    });
  } finally {
    await session.endSession();
  }
  if (!changed) return { ok: false, status: 409, error: "The order changed meanwhile — reload and check its status" };
  await audit({
    ...base(orderId, actor),
    action: "order.mark-paid",
    before: { status: order.status, paymentId: order.payhere?.paymentId ?? null },
    after: { status: "PAID", paymentId: input.paymentId, reason: input.reason, entitlement: order.userId ? (duplicateOf ? `kept ${duplicateOf}` : "granted") : "no account" },
  });
  const note = !order.userId ? " Not linked to a student account — no library access granted." : duplicateOf ? ` The student already had access through ${duplicateOf}; consider refunding.` : " Access granted.";
  return { ok: true, message: `Marked PAID (payment ${input.paymentId}).${note}`, paidUserId: order.userId ?? undefined };
}

// ── Cancel / delete ─────────────────────────────────────────────────────────────────────────

export async function cancelOrder(orderId: string, reason: string | undefined, actor: Actor): Promise<OrderAdminResult> {
  await connectDb();
  const res = await Order.updateOne({ orderId, status: "PENDING" }, { $set: { status: "CANCELLED", statusNote: `cancelled by admin${reason ? `: ${reason}` : ""}`.slice(0, 200) } });
  if (res.matchedCount === 0) return { ok: false, status: 409, error: "Only PENDING orders can be cancelled" };
  await audit({ ...base(orderId, actor), action: "order.cancel", before: { status: "PENDING" }, after: { status: "CANCELLED", reason: reason ?? null } });
  return { ok: true, message: "Order cancelled." };
}

/** Why an order can't be deleted (null = it can). */
export async function deleteBlocker(order: { orderId: string; status: OrderStatus }): Promise<string | null> {
  if (!DELETABLE.includes(order.status)) return `${order.status} orders are kept for accounting — they can't be deleted`;
  const ent = await Entitlement.countDocuments({ orderId: order.orderId });
  return ent > 0 ? "This order backs a library entitlement — revoke/refund instead" : null;
}

export async function deleteOrder(orderId: string, actor: Actor): Promise<OrderAdminResult> {
  await connectDb();
  const order = await Order.findOne({ orderId }).lean();
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  const blocked = await deleteBlocker(order);
  if (blocked) return { ok: false, status: 409, error: blocked };
  const res = await Order.deleteOne({ orderId, status: trusted({ $in: [...DELETABLE] }) });
  if (res.deletedCount === 0) return { ok: false, status: 409, error: "The order changed meanwhile — reload" };
  await audit({
    ...base(orderId, actor),
    action: "order.delete",
    before: { status: order.status, amountCents: order.amountCents, email: order.buyer.email, item: String(order.items[0].resourceId), createdAt: order.createdAt },
    after: null,
  });
  return { ok: true, message: "Order deleted." };
}

/** Unpaid orders (PENDING, or CANCELLED/FAILED) older than `days` with no entitlement. */
async function staleOrderIds(days: number, now = new Date()): Promise<string[]> {
  const cutoff = new Date(now.getTime() - days * DAY);
  const rows = await Order.find({ status: trusted({ $in: [...DELETABLE] }), createdAt: trusted({ $lt: cutoff }) }, { orderId: 1 }).limit(5000).lean();
  const ids = rows.map((r) => r.orderId);
  if (ids.length === 0) return [];
  const backed = new Set((await Entitlement.find({ orderId: trusted({ $in: ids }) }, { orderId: 1 }).lean()).map((e) => e.orderId));
  return ids.filter((id) => !backed.has(id));
}

export async function deleteStaleOrders(days: number, dryRun: boolean, actor: Actor): Promise<{ ok: true; count: number; message: string }> {
  await connectDb();
  const ids = await staleOrderIds(days);
  if (dryRun || ids.length === 0) return { ok: true, count: ids.length, message: `${ids.length} unpaid order(s) older than ${days} days` };
  const res = await Order.deleteMany({ orderId: trusted({ $in: ids }), status: trusted({ $in: [...DELETABLE] }) });
  await audit({ actorId: actor.id, targetType: "order", targetId: "bulk", ipHash: actor.ipHash, ua: actor.ua, action: "order.delete-stale", after: { deleted: res.deletedCount, olderThanDays: days, orderIds: ids.slice(0, 500) } });
  return { ok: true, count: res.deletedCount, message: `Deleted ${res.deletedCount} unpaid order(s) older than ${days} days.` };
}

// ── Timeline ────────────────────────────────────────────────────────────────────────────────

export type TimelineEvent = { at: Date; label: string; tone: "ok" | "warn" | "bad" | "info"; detail?: string };

export async function orderTimeline(order: {
  orderId: string;
  createdAt?: Date | null;
  paidAt?: Date | null;
  expiresAt?: Date | null;
  notifyLog: { at: Date; statusCode?: number | null; sigValid: boolean }[];
}): Promise<TimelineEvent[]> {
  await connectDb();
  const logs = await AuditLog.find({ targetType: "order", targetId: order.orderId }, { action: 1, at: 1, after: 1 }).sort({ at: 1 }).limit(100).lean();
  const events: TimelineEvent[] = [];
  if (order.createdAt) events.push({ at: order.createdAt, label: "Created", tone: "info" });
  for (const n of order.notifyLog) {
    events.push({ at: n.at, label: `PayHere notify · status ${n.statusCode ?? "?"}`, tone: n.sigValid ? "info" : "bad", detail: n.sigValid ? "signature valid" : "signature INVALID" });
  }
  for (const l of logs) {
    const after = (l.after ?? {}) as Record<string, unknown>;
    const detail = typeof after.reason === "string" ? after.reason : typeof after.paymentId === "string" ? `payment ${after.paymentId}` : undefined;
    const tone = /refund|revoke|chargeback|delete|cancel/.test(l.action) ? "warn" : l.action === "order.paid" || l.action === "order.mark-paid" ? "ok" : "info";
    events.push({ at: l.at, label: l.action, tone, detail });
  }
  if (order.paidAt && !logs.some((l) => l.action === "order.paid" || l.action === "order.mark-paid")) events.push({ at: order.paidAt, label: "Paid", tone: "ok" });
  return events.sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ── CSV ─────────────────────────────────────────────────────────────────────────────────────

export const csvCell = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  // Quote everything; neutralise spreadsheet formulas (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function ordersCsv(filter: Parameters<typeof Order.find>[0], sort: Record<string, 1 | -1>, effective: (o: { status: OrderStatus; expiresAt?: Date | null }) => string): Promise<string> {
  await connectDb();
  const rows = await Order.find(filter).sort(sort).limit(10_000).lean();
  const head = ["orderId", "createdAt", "status", "amountLKR", "item", "buyerName", "email", "phone", "paymentId", "method", "paidAt", "statusNote", "lang"];
  const lines = rows.map((o) =>
    [
      o.orderId,
      o.createdAt,
      effective(o),
      (o.amountCents / 100).toFixed(2),
      o.items[0]?.titleSnapshot.en,
      `${o.buyer.firstName} ${o.buyer.lastName}`,
      o.buyer.email,
      o.buyer.phone,
      o.payhere?.paymentId,
      o.payhere?.method,
      o.paidAt,
      o.statusNote,
      o.lang,
    ]
      .map(csvCell)
      .join(","),
  );
  return `﻿${[head.join(","), ...lines].join("\r\n")}\r\n`;
}

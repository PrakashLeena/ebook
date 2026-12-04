import { trusted } from "@/lib/db/trusted";
import type { OrderStatus } from "@/shared/i18n/locales";

/**
 * Order expiry that does not depend on the cron. The daily cron (vercel.json) only tidies the
 * DB; every read of an order goes through these helpers, so a PENDING order whose `expiresAt`
 * has passed is treated as CANCELLED immediately, however late the cron runs.
 * A late, authentic PAID notify still completes the order (see decideNotify).
 */

type Expirable = { status: OrderStatus; expiresAt?: Date | string | null };

/** PENDING and past `expiresAt` (strictly earlier than now — same rule as the cron). */
export function isExpiredPending(order: Expirable, now: Date = new Date()): boolean {
  return order.status === "PENDING" && order.expiresAt != null && new Date(order.expiresAt).getTime() < now.getTime();
}

/** The status to show / act on: an expired PENDING order reads as CANCELLED. */
export function effectiveStatus(order: Expirable, now: Date = new Date()): OrderStatus {
  return isExpiredPending(order, now) ? "CANCELLED" : order.status;
}

/** Mongo filter for PENDING orders that are still payable. */
export function activePendingFilter(now: Date = new Date()) {
  return { status: "PENDING" as const, expiresAt: trusted({ $gte: now }) };
}

/**
 * Mongo filter for "orders whose effective status is X" (admin list). `status` must already be
 * Zod-parsed into an OrderStatus — the operators here are built by us, never from input.
 */
export function effectiveStatusFilter(status: OrderStatus | undefined, now: Date = new Date()) {
  if (!status) return {};
  if (status === "PENDING") return activePendingFilter(now);
  if (status === "CANCELLED") {
    // trusted() must wrap each operator object: sanitizeFilter recurses into $or and does not
    // look at a trusted() around the whole filter.
    return { $or: [{ status: "CANCELLED" as const }, { status: "PENDING" as const, expiresAt: trusted({ $lt: now }) }] };
  }
  return { status };
}

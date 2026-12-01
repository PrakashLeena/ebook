import type { OrderStatus } from "@/shared/i18n/locales";

import { secretMatches } from "./tokens";

/**
 * Can the holder of `token` download this order's file? Pure (unit-tested).
 * Every failure is the same 403 — a wrong token, an unknown order, a refunded / charged-back /
 * unpaid order and a revoked entitlement all look identical from outside.
 */
export type AccessOrder = { status: OrderStatus; downloadTokenHash?: string | null };
export type AccessEntitlement = { revoked?: boolean | null; downloadsUsed: number };

export type AccessDecision =
  | { ok: true; downloadsLeft: number }
  | { ok: false; status: 403; reason: "no-order" | "bad-token" | "not-paid" | "revoked" };

export function decideDownloadAccess(
  order: AccessOrder | null,
  token: unknown,
  entitlement: AccessEntitlement | null,
  maxDownloads: number,
): AccessDecision {
  if (!order) return { ok: false, status: 403, reason: "no-order" };
  if (!secretMatches(token, order.downloadTokenHash)) return { ok: false, status: 403, reason: "bad-token" };
  if (order.status !== "PAID") return { ok: false, status: 403, reason: "not-paid" };
  if (!entitlement || entitlement.revoked) return { ok: false, status: 403, reason: "revoked" };
  return { ok: true, downloadsLeft: Math.max(0, maxDownloads - entitlement.downloadsUsed) };
}

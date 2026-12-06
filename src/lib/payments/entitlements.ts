import "server-only";

import type { ClientSession, Types } from "mongoose";

import { Entitlement } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";

export type GrantResult =
  | { status: "created" | "reactivated" | "unchanged" }
  /** An ACTIVE entitlement backed by a different order already exists (e.g. two orders paid in a race). */
  | { status: "owned-by-other-order"; orderId: string };

const isDuplicateKey = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;

/**
 * The only place an entitlement is granted (PayHere notify, admin grant, guest-order attach).
 * UPSERT on the unique (userId, resourceId):
 *   - none            → insert, backed by `orderId`;
 *   - revoked, and backed by ANOTHER order (refund, then re-buy) → re-activated with the new orderId,
 *     download counter reset, reading progress kept;
 *   - revoked, same order (admin revoke / chargeback)  → left alone unless `restoreSameOrder`
 *     (the explicit admin "grant"; a login or a retried notify must never undo a revoke);
 *   - active          → untouched (idempotent: double notify, repeated sign-ins).
 */
export async function grantEntitlement(
  g: { userId: string; resourceId: Types.ObjectId; orderId: string; restoreSameOrder?: boolean },
  session?: ClientSession,
): Promise<GrantResult> {
  const key = { userId: g.userId, resourceId: g.resourceId };
  const opts = session ? { session } : {};

  const revived = await Entitlement.updateOne(
    {
      ...key,
      revoked: true,
      ...(g.restoreSameOrder ? {} : { orderId: trusted({ $ne: g.orderId }) }),
    },
    { $set: { orderId: g.orderId, revoked: false, downloadsUsed: 0 } },
    opts,
  );
  if (revived.modifiedCount > 0) return { status: "reactivated" };

  try {
    const res = await Entitlement.updateOne(
      key,
      { $setOnInsert: { orderId: g.orderId, revoked: false, downloadsUsed: 0, lastReadPage: 1 } },
      { upsert: true, ...opts },
    );
    if (res.upsertedCount > 0) return { status: "created" };
  } catch (err) {
    if (!isDuplicateKey(err)) throw err; // a concurrent grant inserted it first: fall through and inspect
  }
  const existing = await Entitlement.findOne(key, { orderId: 1, revoked: 1 }, opts).lean();
  if (existing && !existing.revoked && existing.orderId !== g.orderId) return { status: "owned-by-other-order", orderId: existing.orderId };
  return { status: "unchanged" };
}

/** True when the student already has ACTIVE access to the item (checkout answers 409). */
export async function ownsActiveEntitlement(userId: string, resourceId: Types.ObjectId): Promise<boolean> {
  return (await Entitlement.exists({ userId, resourceId, revoked: false })) != null;
}

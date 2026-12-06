import "server-only";

import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { grantEntitlement } from "@/lib/payments/entitlements";
import { trusted } from "@/lib/db/trusted";

export const normalizeAccountEmail = (email: string) => email.trim().toLowerCase();
const emailPattern = (email: string) => new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

/** Idempotently associate legacy guest purchases with the verified account email. */
export async function attachGuestOrders(userId: string, email: string): Promise<void> {
  const normalizedEmail = normalizeAccountEmail(email);
  if (!userId || !normalizedEmail) return;

  await connectDb();
  await Order.updateMany(
    { userId: trusted({ $exists: false }), "buyer.email": emailPattern(normalizedEmail) },
    { $set: { userId } },
  );
  const paidOrders = await Order.find(
    { userId, "buyer.email": emailPattern(normalizedEmail), status: "PAID" },
    { orderId: 1, items: 1 },
  ).lean();

  for (const order of paidOrders) {
    const resourceId = order.items[0]?.resourceId;
    if (!resourceId) continue;
    await grantEntitlement({ userId, resourceId, orderId: order.orderId });
  }
}

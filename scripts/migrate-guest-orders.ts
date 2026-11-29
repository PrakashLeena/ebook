/**
 * One-off, idempotent migration for "public users never log in" (guest checkout):
 *   npm run migrate:guest-orders
 *
 * - entitlements: drop the old unique { userId, resourceId } index (with no userId every second
 *   sale of the same item would hit E11000) and build the new unique { orderId } index.
 * - orders: drop the old { userId, createdAt } index, build { "buyer.email", createdAt }.
 * - ratelimits: TTL index on expiresAt (also created lazily by the app).
 * - Reports legacy orders without a buyer (created before this change) — they keep working for
 *   the admin list, but have no download link; resolve them by hand if any were PAID.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { Entitlement, Order } = await import("@/lib/db/models");
  const { RATE_LIMIT_COLLECTION } = await import("@/lib/security/ratelimit");
  const conn = await connectDb();
  try {
    // syncIndexes() drops indexes that are no longer in the schema and builds the new ones.
    console.log("entitlements: dropped", await Entitlement.syncIndexes());
    console.log("orders: dropped", await Order.syncIndexes());
    await conn.connection.db!.collection(RATE_LIMIT_COLLECTION).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl_expiresAt" });
    console.log("ratelimits: TTL index ok");

    const legacy = await Order.collection.countDocuments({ buyer: { $exists: false } });
    const legacyPaid = await Order.collection.countDocuments({ buyer: { $exists: false }, status: "PAID" });
    console.log(`legacy orders without buyer: ${legacy} (PAID: ${legacyPaid})`);
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

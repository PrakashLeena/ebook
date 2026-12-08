import "server-only";

import { connectDb } from "@/lib/db/connect";
import { bundleKey } from "@/lib/r2/keys";

/**
 * Index of built ZIP bundles → the resources inside (docs/18 S1), so deleting a paper can also
 * delete every cached ZIP that contains it. `{ _id: packageHash, key, resourceIds, createdAt }`;
 * the TTL matches the 30-day R2 lifecycle on bundles/.
 */
type BundleDoc = { _id: string; key: string; resourceIds: string[]; createdAt: Date };

const TTL_SECONDS = 30 * 24 * 3600;
let indexed = false;

async function bundles() {
  const conn = await connectDb();
  const col = conn.connection.db!.collection<BundleDoc>("packagebundles");
  if (!indexed) {
    indexed = true;
    await Promise.all([
      col.createIndex({ resourceIds: 1 }),
      col.createIndex({ createdAt: 1 }, { expireAfterSeconds: TTL_SECONDS }),
    ]).catch((err) => {
      indexed = false;
      console.warn("packagebundles index", err instanceof Error ? err.message : err);
    });
  }
  return col;
}

/** Remember which resources a freshly built bundle holds. Never throws (the ZIP itself is fine). */
export async function recordBundle(hash: string, resourceIds: string[]): Promise<void> {
  try {
    const col = await bundles();
    await col.updateOne(
      { _id: hash },
      { $set: { key: bundleKey(hash), resourceIds: [...new Set(resourceIds.map(String))], createdAt: new Date() } },
      { upsert: true },
    );
  } catch (err) {
    console.error("bundle index write failed", err instanceof Error ? err.message : err);
  }
}

/** Bundles that contain this resource. */
export async function bundlesContaining(resourceId: string): Promise<{ hash: string; key: string }[]> {
  const col = await bundles();
  const docs = await col.find({ resourceIds: resourceId }, { projection: { key: 1 } }).toArray();
  return docs.map((d) => ({ hash: d._id, key: d.key }));
}

/** Forget bundles (after their objects were deleted) and any build locks for them. */
export async function forgetBundles(hashes: string[]): Promise<void> {
  if (hashes.length === 0) return;
  const conn = await connectDb();
  const db = conn.connection.db!;
  await Promise.all([
    // trusted-check-ignore: raw driver, hashes come from our own index documents
    db.collection<BundleDoc>("packagebundles").deleteMany({ _id: { $in: hashes } }),
    // trusted-check-ignore: raw driver, hashes come from our own index documents
    db.collection<{ _id: string }>("packagelocks").deleteMany({ _id: { $in: hashes } }),
  ]);
}

import "server-only";

import { connectDb } from "@/lib/db/connect";

/** Lock doc `{ _id: packageHash, lockedUntil }` so identical requests don't build twice (§4.7). */
type LockDoc = { _id: string; lockedUntil: Date };

const LOCK_MS = 5 * 60 * 1000; // > maxDuration (300 s): a crashed builder's lock expires on its own

async function locks() {
  const conn = await connectDb();
  return conn.connection.db!.collection<LockDoc>("packagelocks");
}

/** Try to take the build lock. Returns false while another (live) builder holds it. */
export async function acquireBuildLock(hash: string): Promise<boolean> {
  const col = await locks();
  const now = new Date();
  try {
    await col.insertOne({ _id: hash, lockedUntil: new Date(now.getTime() + LOCK_MS) });
    return true;
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    // Held — take it over only if it has expired (builder crashed / timed out).
    const res = await col.findOneAndUpdate(
      // trusted-check-ignore: raw driver (packagelocks collection), not sanitized
      { _id: hash, lockedUntil: { $lt: now } },
      { $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
    );
    return res !== null;
  }
}

export async function releaseBuildLock(hash: string): Promise<void> {
  const col = await locks();
  await col.deleteOne({ _id: hash });
}

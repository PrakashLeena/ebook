import { Types } from "mongoose";
import { after } from "next/server";
import { z } from "zod";

import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Resource } from "@/lib/db/models";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ id: objectId }).strict();
const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/download-count (docs/19 T5) — `navigator.sendBeacon` from a direct CDN download.
 * Fire-and-forget: always 204 (the download has already started), counts only published free
 * public files, same-site only, rate-limited like /api/download (excess beacons are just dropped).
 */
export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const raw = await request.text().catch(() => "");
  if (raw.length > 200) return noContent();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return noContent();
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return noContent();

  const ipHash = hashIp(clientIp(request.headers));
  const limited = await rateLimit("downloadFree", ipHash);
  if (!limited.ok) return noContent();

  after(async () => {
    try {
      await connectDb();
      const _id = new Types.ObjectId(parsed.data.id);
      const res = await Resource.updateOne({ _id, status: "published", isPaid: false, bucket: "public" }, { $inc: { downloadCount: 1 } });
      if (res.matchedCount === 1) await DownloadEvent.create({ resourceId: _id, ipHash, kind: "single" });
    } catch (err) {
      console.error("download count failed", err instanceof Error ? err.message : err);
    }
  });
  return noContent();
}

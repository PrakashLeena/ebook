import { Types } from "mongoose";
import { after, NextResponse } from "next/server";
import { z } from "zod";

import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Resource } from "@/lib/db/models";
import { publicEnv } from "@/lib/env";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { publicObjectUrl } from "@/lib/r2/keys";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: objectId }).strict();
const querySchema = z.object({ lang: z.enum(LANGS).optional() });

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status: number) => Response.json(body, { status, headers: noStore });

/**
 * GET /api/download/[id] (docs/04-downloads.md §3)
 * free → 302 to the public CDN (rate limited per IP). Paid → 403 (or, for a page navigation,
 * the checkout page): paid files are only served via the emailed order link.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/download/[id]">) {
  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) return json({ error: "Not found" }, 404);
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  const lang: Lang = query.success && query.data.lang ? query.data.lang : "en";
  const resourceId = params.data.id;

  await connectDb();
  const resource = await Resource.findOne(
    { _id: new Types.ObjectId(resourceId), status: "published" },
    { isPaid: 1, r2Key: 1, bucket: 1 },
  ).lean();
  if (!resource) return json({ error: "Not found" }, 404); // drafts/archived never revealed

  const ip = clientIp(request.headers);
  const ipHash = hashIp(ip);

  // ── Free: count + 302 to the CDN ────────────────────────────────────────────────────────
  // (A free elaboration is in the private bucket and opens only in the signed-in Library.)
  if (!resource.isPaid && resource.bucket === "public") {
    const limited = await rateLimit("downloadFree", ipHash);
    if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);

    const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
    if (!base) return json({ error: "Downloads are not configured" }, 503);

    after(async () => {
      try {
        await DownloadEvent.create({ resourceId: resource._id, ipHash, kind: "single" });
        await Resource.updateOne({ _id: resource._id }, { $inc: { downloadCount: 1 } });
      } catch (err) {
        console.error("download event failed", err instanceof Error ? err.message : err);
      }
    });
    return NextResponse.redirect(publicObjectUrl(base, resource.r2Key), { status: 302, headers: noStore });
  }

  // Retired paid endpoint: do not redirect to checkout or expose a PDF URL.
  return json({ error: "Paid downloads are no longer available. Open your Library." }, 410);
}

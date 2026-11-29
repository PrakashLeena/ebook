import { Types } from "mongoose";
import { after, NextResponse } from "next/server";
import { z } from "zod";

import { siteConfig } from "@/config/site";
import { AuthError, requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Entitlement, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { tf } from "@/lib/i18n/ui";
import { ensureWatermarked } from "@/lib/pdf/ensureWatermarked";
import { publicObjectUrl } from "@/lib/r2/keys";
import { presignGet } from "@/lib/r2/presign";
import { clientIp, hashIp } from "@/lib/security/ip";
import { loginRedirectPath } from "@/lib/security/proxy-rules";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // first paid download builds the watermarked copy

const paramsSchema = z.object({ id: objectId }).strict();
const querySchema = z.object({ lang: z.enum(LANGS).optional() });

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status: number) => Response.json(body, { status, headers: noStore });

/** A plain <a href> navigation (not fetch) → send people to pages instead of JSON errors. */
const isNavigation = (request: Request) =>
  request.headers.get("sec-fetch-mode") === "navigate" || (request.headers.get("accept") ?? "").includes("text/html");

/**
 * GET /api/download/[id] (docs/04-downloads.md §3)
 * free → 302 to the public CDN · paid → session + entitlement + cap + watermark + presigned GET (≤120 s)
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
    { isPaid: 1, bucket: 1, r2Key: 1, fileName: 1, watermark: 1, maxDownloadsPerPurchase: 1, mime: 1 },
  ).lean();
  if (!resource) return json({ error: "Not found" }, 404); // drafts/archived never revealed

  const ip = clientIp(request.headers);
  const ipHash = hashIp(ip);

  // ── Free: count + 302 to the CDN ────────────────────────────────────────────────────────
  if (!resource.isPaid) {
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

  // ── Paid: who is asking? (user id from the SESSION only — never from the request) ──────
  let user;
  try {
    user = await requireUser();
  } catch (err) {
    if (err instanceof AuthError && err.status === 401) {
      if (isNavigation(request)) {
        const next = `/api/download/${resourceId}?lang=${lang}`;
        return NextResponse.redirect(new URL(loginRedirectPath(lang, next), request.url), { status: 302, headers: noStore });
      }
      return json({ error: "Unauthorized" }, 401);
    }
    if (err instanceof AuthError) return json({ error: "Forbidden" }, 403);
    throw err;
  }

  const limited = await rateLimit("downloadPaid", user.id);
  if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);

  const userId = new Types.ObjectId(user.id);
  const entitlement = await Entitlement.findOne({ userId, resourceId: resource._id, revoked: false }).lean();
  if (!entitlement) return json({ error: "Forbidden" }, 403);

  const max = resource.maxDownloadsPerPurchase;
  if (entitlement.downloadsUsed >= max) {
    return json({ error: tf(lang, "downloadLimitReached", { email: siteConfig.contactEmail }) }, 429);
  }

  // Build (or reuse) the buyer's watermarked copy BEFORE spending a download.
  const key = resource.watermark
    ? await ensureWatermarked({
        orderId: entitlement.orderId,
        resourceId,
        source: { bucket: resource.bucket, key: resource.r2Key },
        email: user.email,
      })
    : resource.r2Key;

  // Atomic: only count the download if the cap still allows it (two parallel taps can't overspend).
  const spent = await Entitlement.findOneAndUpdate(
    { _id: entitlement._id, revoked: false, downloadsUsed: trusted({ $lt: max }) },
    { $inc: { downloadsUsed: 1 } },
    { new: true },
  ).lean();
  if (!spent) return json({ error: tf(lang, "downloadLimitReached", { email: siteConfig.contactEmail }) }, 429);

  const url = await presignGet("private", key, { fileName: resource.fileName, contentType: resource.mime });

  after(async () => {
    try {
      await DownloadEvent.create({ resourceId: resource._id, userId, ipHash, kind: "single" });
      await Resource.updateOne({ _id: resource._id }, { $inc: { downloadCount: 1 } });
    } catch (err) {
      console.error("download event failed", err instanceof Error ? err.message : err);
    }
  });

  return NextResponse.redirect(url, { status: 302, headers: noStore });
}

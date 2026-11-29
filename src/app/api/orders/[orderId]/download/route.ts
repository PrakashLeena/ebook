import { after, NextResponse } from "next/server";

import { siteConfig } from "@/config/site";
import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Entitlement, Order, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { tf } from "@/lib/i18n/ui";
import { decideDownloadAccess } from "@/lib/payments/access";
import { ensureWatermarked } from "@/lib/pdf/ensureWatermarked";
import { presignGet } from "@/lib/r2/presign";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { orderDownloadSchema, orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // first download builds the watermarked copy

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status: number) => Response.json(body, { status, headers: noStore });
const forbidden = () => json({ error: "Forbidden" }, 403);

/**
 * POST /api/orders/[orderId]/download (form field `t` = the emailed token) — docs/04-downloads.md §3.
 * A POST (from the download page's button) so link scanners / prefetchers that GET the emailed
 * URL never spend a download. Token (constant-time) + PAID + not revoked + cap → watermark
 * (buyer email + order id) → presigned GET (≤120 s) from the private bucket.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/orders/[orderId]/download">) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return forbidden();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return forbidden();
  }
  const input = orderDownloadSchema.safeParse({ t: form.get("t"), lang: form.get("lang") ?? undefined });
  if (!input.success) return forbidden();
  const { t: token, lang } = input.data;

  const ipHash = hashIp(clientIp(request.headers));
  const limited = await rateLimit("downloadPaid", ipHash);
  if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);

  await connectDb();
  const order = await Order.findOne({ orderId: orderId.data }, { status: 1, downloadTokenHash: 1, buyer: 1, items: 1 }).lean();
  const [entitlement, resource] = order
    ? await Promise.all([
        Entitlement.findOne({ orderId: orderId.data }).lean(),
        Resource.findById(order.items[0].resourceId, { bucket: 1, r2Key: 1, fileName: 1, watermark: 1, maxDownloadsPerPurchase: 1, mime: 1 }).lean(),
      ])
    : [null, null];
  const access = decideDownloadAccess(order, token, entitlement, resource?.maxDownloadsPerPurchase ?? 0);
  if (!access.ok || !order || !entitlement || !resource) return forbidden();

  const max = resource.maxDownloadsPerPurchase;
  const limitReached = () => json({ error: tf(lang, "downloadLimitReached", { email: siteConfig.contactEmail }) }, 429);
  if (access.downloadsLeft <= 0) return limitReached();

  // Build (or reuse) the buyer's watermarked copy BEFORE spending a download.
  const resourceId = String(resource._id);
  const key = resource.watermark
    ? await ensureWatermarked({
        orderId: orderId.data,
        resourceId,
        source: { bucket: resource.bucket, key: resource.r2Key },
        email: order.buyer.email,
      })
    : resource.r2Key;

  // Atomic: only count the download if the cap still allows it (two parallel taps can't overspend).
  const spent = await Entitlement.findOneAndUpdate(
    { _id: entitlement._id, revoked: false, downloadsUsed: trusted({ $lt: max }) },
    { $inc: { downloadsUsed: 1 } },
    { new: true },
  ).lean();
  if (!spent) return limitReached();

  const url = await presignGet("private", key, { fileName: resource.fileName, contentType: resource.mime });

  after(async () => {
    try {
      await DownloadEvent.create({ resourceId: resource._id, orderId: orderId.data, ipHash, kind: "single" });
      await Resource.updateOne({ _id: resource._id }, { $inc: { downloadCount: 1 } });
    } catch (err) {
      console.error("download event failed", err instanceof Error ? err.message : err);
    }
  });

  // 303: the browser follows the form POST with a GET to the presigned URL.
  return NextResponse.redirect(url, { status: 303, headers: noStore });
}

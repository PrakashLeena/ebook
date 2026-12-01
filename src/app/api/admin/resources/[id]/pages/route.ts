import { z } from "zod";

import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { Resource } from "@/lib/db/models";
import { connectDb } from "@/lib/db/connect";
import { paidPageKey } from "@/lib/r2/keys";
import { presignPut } from "@/lib/r2/presign";
import { headObject, readHeadBytes } from "@/lib/r2/objects";
import { audit } from "@/lib/security/audit";
import { rejectCrossSite } from "@/lib/security/origin";
import { serverEnv } from "@/lib/env";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const pageActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("presign"),
    page: z.number().int().min(1).max(100_000),
    width: z.union([z.literal(800), z.literal(1400)]),
    size: z.number().int().min(16).max(20 * 1024 * 1024),
  }).strict(),
  z.object({ action: z.literal("finalize"), pageCount: z.number().int().min(1).max(100_000) }).strict(),
]);

export const POST = withAdmin<RouteContext<"/api/admin/resources/[id]/pages">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Resource not found");
  const input = await parseBody(request, pageActionSchema);
  if (input instanceof Response) return input;
  try {
    await connectDb();
    const resource = await Resource.findOne(
      { _id: id.data, isPaid: true, bucket: "private" },
      { pagesPrefix: 1, pagesReady: 1, pageCount: 1 },
    ).lean();
    if (!resource?.pagesPrefix) return fail(404, "Paid resource not found");

    if (input.action === "presign") {
      const key = paidPageKey(resource.pagesPrefix, input.page, input.width);
      const url = await presignPut("private", key, {
        contentType: "image/webp",
        contentLength: input.size,
        ttlSeconds: serverEnv().R2_PRESIGN_PUT_TTL,
      });
      return Response.json({ url, key }, { headers: { "Cache-Control": "no-store" } });
    }

    const widths = [800, 1400] as const;
    for (let page = 1; page <= input.pageCount; page += 1) {
      for (const width of widths) {
        const key = paidPageKey(resource.pagesPrefix, page, width);
        const head = await headObject("private", key);
        if (!head || head.contentType !== "image/webp" || head.size < 16 || head.size > 20 * 1024 * 1024) {
          return fail(400, `Page image ${page} at ${width}px is missing or invalid`);
        }
        const bytes = await readHeadBytes("private", key, 12);
        if (String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF" || String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") {
          return fail(400, `Page image ${page} at ${width}px is not WebP`);
        }
      }
    }
    const updated = await Resource.updateOne(
      { _id: id.data, isPaid: true, pagesPrefix: resource.pagesPrefix },
      { $set: { pageCount: input.pageCount, pagesReady: true, pageWidths: [...widths] } },
    );
    if (!updated.modifiedCount && !resource.pagesReady) return fail(409, "Could not finalize page assets");
    await audit({
      actorId: admin.id,
      action: "resource.pages-ready",
      targetType: "resource",
      targetId: id.data,
      after: { pageCount: input.pageCount, widths },
      ...actorFrom(request, admin.id),
    });
    return ok({ pageCount: input.pageCount, pagesReady: true });
  } catch (error) {
    return handleAdminError(error);
  }
});

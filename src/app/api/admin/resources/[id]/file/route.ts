import { Types } from "mongoose";

import { fail } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { presignGet } from "@/lib/r2/presign";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET — admin preview of a resource's stored PDF (docs/19 T4 "Preview" on Elaboration PDFs):
 * requireAdmin, then a 302 to a presigned GET (inline, ≤ 120 s) — the same rule as paid
 * downloads (CLAUDE.md rule 6), with the admin check in place of the entitlement check.
 */
export const GET = withAdmin<RouteContext<"/api/admin/resources/[id]/file">>(async (_request, ctx) => {
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  await connectDb();
  const doc = await Resource.findById(new Types.ObjectId(id.data), { bucket: 1, r2Key: 1, format: 1, mime: 1 }).lean();
  if (!doc?.r2Key || doc.format !== "pdf") return fail(404, "No PDF for this resource");
  const url = await presignGet(doc.bucket, doc.r2Key, { ttlSeconds: 120, contentType: "application/pdf" });
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
});

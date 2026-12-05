import { z } from "zod";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, ReadingProgress } from "@/lib/db/models";
import { ownedLibraryItem } from "@/lib/library/owned";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

const progressSchema = z.object({ page: z.number().int().min(1).max(100_000) }).strict();

export async function POST(request: Request, ctx: RouteContext<"/api/library/[id]/progress">) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    const id = objectId.safeParse((await ctx.params).id);
    const input = progressSchema.safeParse(await request.json().catch(() => null));
    if (!id.success || !input.success) return Response.json({ error: "Invalid request" }, { status: 400, headers: NO_INDEX });
    const item = await ownedLibraryItem(user.id, id.data);
    if (!item) return Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
    if (input.data.page > (item.resource.pageCount ?? 0)) return Response.json({ error: "Invalid page" }, { status: 400, headers: NO_INDEX });
    await connectDb();
    if (item.entitlement) {
      await Entitlement.updateOne(
        { _id: item.entitlement._id, userId: user.id, revoked: false },
        { $set: { lastReadPage: input.data.page } },
      );
    } else {
      // Free elaboration: no entitlement row of its own.
      await ReadingProgress.updateOne(
        { userId: user.id, resourceId: item.resource._id },
        { $set: { lastReadPage: input.data.page } },
        { upsert: true },
      );
    }
    return Response.json({ ok: true }, { headers: NO_INDEX });
  } catch (error) {
    return authErrorResponse(error);
  }
}

import { Types } from "mongoose";
import { z } from "zod";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { ReadingProgress } from "@/lib/db/models";
import { openableIds } from "@/lib/library/owned";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

const positionSchema = z.object({ sec: z.number().int().min(0).max(24 * 3600) }).strict();

/**
 * POST /api/library/[id]/position {sec} — where the student is in an elaboration video
 * (docs/14 R5.2 "continue watching"). Only for items they can open; kept in ReadingProgress.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/library/[id]/position">) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    const id = objectId.safeParse((await ctx.params).id);
    const input = positionSchema.safeParse(await request.json().catch(() => null));
    if (!id.success || !input.success) return Response.json({ error: "Invalid request" }, { status: 400, headers: NO_INDEX });
    const limited = await rateLimit("elabPosition", user.id);
    if (!limited.ok) return Response.json({ error: "Too many requests" }, { status: 429, headers: { ...NO_INDEX, "Retry-After": String(limited.retryAfter) } });
    if (!(await openableIds(user.id, [id.data])).has(id.data)) return Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
    await connectDb();
    await ReadingProgress.updateOne(
      { userId: user.id, resourceId: new Types.ObjectId(id.data) },
      { $set: { lastPositionSec: input.data.sec } },
      { upsert: true },
    );
    return Response.json({ ok: true }, { headers: NO_INDEX });
  } catch (error) {
    return authErrorResponse(error);
  }
}

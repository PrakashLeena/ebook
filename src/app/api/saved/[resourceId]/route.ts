import { Types } from "mongoose";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { SavedItem } from "@/lib/db/models";
import { openableIds } from "@/lib/library/owned";
import { SAVED_MAX } from "@/lib/library/saved";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } as const;
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...HEADERS, ...extra } });

type Ctx = RouteContext<"/api/saved/[resourceId]">;

/** Shared checks: same-site (or bearer), signed-in student on an active device, valid id, rate limit. */
async function guard(request: Request, ctx: Ctx): Promise<{ userId: string; id: string } | Response> {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  const { user } = await requireLibraryUser();
  const id = objectId.safeParse((await ctx.params).resourceId);
  if (!id.success) return json({ error: "Invalid request" }, 400);
  const limited = await rateLimit("saved", user.id);
  if (!limited.ok) return json({ error: "Too many requests" }, 429, { "Retry-After": String(limited.retryAfter) });
  return { userId: user.id, id: id.data };
}

/** PUT /api/saved/[resourceId] — save (idempotent). Only items the student can open: else 403 "Buy to save". */
export async function PUT(request: Request, ctx: Ctx) {
  try {
    const g = await guard(request, ctx);
    if (g instanceof Response) return g;
    if (!(await openableIds(g.userId, [g.id])).has(g.id)) return json({ error: "Buy to save" }, 403);
    await connectDb();
    const resourceId = new Types.ObjectId(g.id);
    if (!(await SavedItem.exists({ userId: g.userId, resourceId }))) {
      if ((await SavedItem.countDocuments({ userId: g.userId })) >= SAVED_MAX) return json({ error: "Saved list is full" }, 409);
      await SavedItem.updateOne({ userId: g.userId, resourceId }, { $setOnInsert: { userId: g.userId, resourceId } }, { upsert: true });
    }
    return json({ saved: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/** DELETE /api/saved/[resourceId] — unsave (idempotent). */
export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const g = await guard(request, ctx);
    if (g instanceof Response) return g;
    await connectDb();
    await SavedItem.deleteOne({ userId: g.userId, resourceId: new Types.ObjectId(g.id) });
    return json({ saved: false });
  } catch (error) {
    return authErrorResponse(error);
  }
}

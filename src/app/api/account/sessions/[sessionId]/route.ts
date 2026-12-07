import { authId, authRef } from "@/lib/auth/ids";
import { z } from "zod";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function DELETE(request: Request, ctx: RouteContext<"/api/account/sessions/[sessionId]">) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    if (user.role !== "STUDENT") return Response.json({ error: "Student account required" }, { status: 403, headers: NO_INDEX });
    const sessionId = z.string().regex(/^[0-9a-f]{24}$/i).safeParse((await ctx.params).sessionId);
    if (!sessionId.success) return Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
    const conn = await connectDb();
    const result = await conn.connection.db!.collection("session").deleteOne({
      _id: authId(sessionId.data),
      userId: authRef(user.id),
    });
    return result.deletedCount
      ? Response.json({ ok: true }, { headers: NO_INDEX })
      : Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
  } catch (error) {
    return authErrorResponse(error);
  }
}

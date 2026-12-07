import { z } from "zod";
import { authId, authRef } from "@/lib/auth/ids";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request, ctx: RouteContext<"/api/account/devices/[id]">) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    const id = z.string().regex(/^[0-9a-f]{24}$/i).safeParse((await ctx.params).id);
    if (!id.success) return Response.json({ error: "Not found" }, { status: 404 });
    const conn = await connectDb();
    const result = await conn.connection.db!.collection("session").deleteOne({
      _id: authId(id.data),
      userId: authRef(user.id),
    });
    return result.deletedCount ? new Response(null, { status: 204 }) : Response.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

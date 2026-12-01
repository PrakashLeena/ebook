import { z } from "zod";
import { Types } from "mongoose";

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
    const id = z.string().min(1).max(128).safeParse((await ctx.params).id);
    if (!id.success) return Response.json({ error: "Not found" }, { status: 404 });
    const conn = await connectDb();
    const result = await conn.connection.db!.collection("session").deleteOne({
      _id: id.data as unknown as Types.ObjectId,
      userId: user.id as unknown as Types.ObjectId,
    });
    return result.deletedCount ? new Response(null, { status: 204 }) : Response.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

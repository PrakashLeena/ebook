import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { authId, authRef } from "@/lib/auth/ids";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, McqAttempt, Order } from "@/lib/db/models";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    if (user.role !== "STUDENT") return Response.json({ error: "Student account required" }, { status: 403 });
    const conn = await connectDb();
    await conn.connection.db!.collection("session").deleteMany({ userId: authRef(user.id) });
    await conn.connection.db!.collection("account").deleteMany({ userId: authRef(user.id) });
    await conn.connection.db!.collection("user").deleteOne({ _id: authId(user.id) });
    await Order.updateMany({ userId: user.id }, { $unset: { userId: 1 } });
    await Entitlement.updateMany({ userId: user.id }, { $unset: { userId: 1 } });
    await McqAttempt.deleteMany({ userId: user.id }); // practice history is personal data (docs/18 S5)
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return authErrorResponse(error);
  }
}

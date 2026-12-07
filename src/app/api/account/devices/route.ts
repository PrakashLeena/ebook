import { authRef } from "@/lib/auth/ids";
import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user, session } = await requireLibraryUser();
    const conn = await connectDb();
    const devices = await conn.connection.db!
      .collection("session")
      .find({ userId: authRef(user.id), expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .project<{ _id: unknown; createdAt?: Date; userAgent?: string; ipAddress?: string }>({
        _id: 1,
        createdAt: 1,
        userAgent: 1,
        ipAddress: 1,
      })
      .toArray();
    return Response.json(
      {
        devices: devices.slice(0, 2).map((device) => ({
          id: String(device._id),
          createdAt: device.createdAt?.toISOString() ?? null,
          userAgent: device.userAgent ?? "Unknown device",
          current: String(device._id) === String(session.session.id),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

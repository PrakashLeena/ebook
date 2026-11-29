import { Types } from "mongoose";
import { z } from "zod";

import { getSession } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idsSchema = z
  .string()
  .max(100 * 25)
  .transform((s) => s.split(",").filter(Boolean))
  .pipe(z.array(objectId).min(1).max(100));

const headers = { "Cache-Control": "private, no-store" };

/**
 * GET /api/me/entitlements?ids=a,b,c → which of these paid resources the CURRENT user owns
 * (and downloads left). Lets ISR-cached pages swap Buy → Download on the client.
 * Logged out → empty list (200), so pages can call it unconditionally.
 */
export async function GET(request: Request) {
  const parsed = idsSchema.safeParse(new URL(request.url).searchParams.get("ids") ?? "");
  if (!parsed.success) return Response.json({ error: "Invalid ids" }, { status: 400, headers });

  const session = await getSession();
  if (!session) return Response.json({ loggedIn: false, owned: [] }, { headers });

  await connectDb();
  const ids = [...new Set(parsed.data)].map((id) => new Types.ObjectId(id));
  const ents = await Entitlement.find(
    { userId: new Types.ObjectId(session.user.id), resourceId: trusted({ $in: ids }), revoked: false },
    { resourceId: 1, downloadsUsed: 1 },
  ).lean();
  if (ents.length === 0) return Response.json({ loggedIn: true, owned: [] }, { headers });

  const caps = await Resource.find({ _id: trusted({ $in: ents.map((e) => e.resourceId) }) }, { maxDownloadsPerPurchase: 1 }).lean();
  const capById = new Map(caps.map((c) => [String(c._id), c.maxDownloadsPerPurchase]));

  return Response.json(
    {
      loggedIn: true,
      owned: ents.map((e) => ({
        id: String(e.resourceId),
        downloadsLeft: Math.max(0, (capById.get(String(e.resourceId)) ?? 0) - e.downloadsUsed),
      })),
    },
    { headers },
  );
}

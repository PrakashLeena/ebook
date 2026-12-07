import { Types } from "mongoose";
import { z } from "zod";

import { AuthError, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { ReadingProgress } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ownedLibrary } from "@/lib/library/owned";
import { profileWithCounts } from "@/lib/library/profile";
import { savedIdSet } from "@/lib/library/saved";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

const INCLUDES = ["owned", "saved", "progress"] as const;
const includeSchema = z
  .string()
  .max(64)
  .transform((v) => v.split(",").map((s) => s.trim()))
  .pipe(z.array(z.enum(INCLUDES)))
  .catch([]);

/**
 * GET /api/me[?include=owned,saved,progress] (docs/13 B5, docs/16 F4) — everything the header
 * menu, Buy/Open buttons and Save hearts need, in ONE request per page (the client store caches it
 * for 60 s). Always 200 so anonymous visitors get no console error and pages stay ISR-cached:
 *   { signedIn: false }
 *   { signedIn: true, profile, owned?: id[], saved?: id[], progress?: { [id]: sec } }
 */
export async function GET(request: Request) {
  const include = new Set(includeSchema.parse(new URL(request.url).searchParams.get("include") ?? ""));
  let user;
  try {
    ({ user } = await requireLibraryUser());
  } catch (error) {
    if (error instanceof AuthError) return Response.json({ signedIn: false }, { headers: HEADERS });
    throw error;
  }
  await connectDb();
  const [owned, saved, progress] = await Promise.all([
    ownedLibrary(user.id).then(({ resources }) => resources.map((r) => String(r._id))),
    savedIdSet(user.id).then((s) => [...s]),
    include.has("progress")
      ? ReadingProgress.find({ userId: user.id, lastPositionSec: trusted({ $gt: 0 }) }, { resourceId: 1, lastPositionSec: 1 })
          .limit(500)
          .lean()
          .then((rows) => Object.fromEntries(rows.map((r) => [String(r.resourceId as Types.ObjectId), r.lastPositionSec ?? 0])))
      : Promise.resolve(undefined),
  ]);
  return Response.json(
    {
      signedIn: true,
      profile: profileWithCounts(user, { owned: owned.length, saved: saved.length }),
      ...(include.has("owned") ? { owned } : {}),
      ...(include.has("saved") ? { saved } : {}),
      ...(progress ? { progress } : {}),
    },
    { headers: HEADERS },
  );
}

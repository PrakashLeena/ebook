import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Category, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ELABORATIONS } from "@/shared/categories";

/**
 * An HTML elaboration the frame endpoint may serve: published (any non-archived status for an
 * admin preview), in the Elaborations category, format html-notes / html-video.
 * Access (free or owned) is checked separately by the caller.
 */
export async function frameItem(id: string, opts: { preview: boolean }) {
  await connectDb();
  const cat = await Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean();
  if (!cat) return null;
  const r = await Resource.findOne(
    {
      _id: new Types.ObjectId(id),
      categoryId: cat._id,
      format: trusted({ $in: ["html-notes", "html-video"] as ("html-notes" | "html-video")[] }),
      status: opts.preview ? trusted({ $ne: "archived" as const }) : "published",
    },
    { format: 1, r2Key: 1, mobileKey: 1, audioKey: 1, audioMime: 1, durationSec: 1 },
  ).lean();
  if (!r) return null;
  return {
    format: r.format as "html-notes" | "html-video",
    r2Key: r.r2Key,
    mobileKey: r.mobileKey ?? undefined,
    audioKey: r.audioKey ?? undefined,
    audioMime: r.audioMime ?? undefined,
    durationSec: r.durationSec ?? undefined,
  };
}

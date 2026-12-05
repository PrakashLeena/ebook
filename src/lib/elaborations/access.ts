import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { ReadingProgress } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { openableIds } from "@/lib/library/owned";
import { savedIdSet } from "@/lib/library/saved";

/** Per-student state of a subject's elaborations: which open, which are saved, video progress (0–1). */
export type ElabAccess = { open: Set<string>; saved: Set<string>; progress: Map<string, number> };

export async function elabAccess(userId: string, items: ResourceItem[]): Promise<ElabAccess> {
  if (items.length === 0) return { open: new Set(), saved: new Set(), progress: new Map() };
  const ids = items.map((i) => i.id);
  const videos = items.filter((i) => i.durationSec && (i.format === "html-video" || i.format === "mp4"));
  await connectDb();
  const [open, saved, rows] = await Promise.all([
    openableIds(userId, ids),
    savedIdSet(userId),
    videos.length
      ? ReadingProgress.find(
          { userId, resourceId: trusted({ $in: videos.map((v) => new Types.ObjectId(v.id)) }), lastPositionSec: trusted({ $gt: 0 }) },
          { resourceId: 1, lastPositionSec: 1 },
        ).lean()
      : Promise.resolve([]),
  ]);
  const duration = new Map(videos.map((v) => [v.id, v.durationSec ?? 0]));
  const progress = new Map<string, number>();
  for (const r of rows) {
    const d = duration.get(String(r.resourceId)) ?? 0;
    if (d > 0 && r.lastPositionSec) progress.set(String(r.resourceId), Math.min(1, r.lastPositionSec / d));
  }
  return { open, saved, progress };
}

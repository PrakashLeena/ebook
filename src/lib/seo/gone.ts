import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";

/**
 * Slugs (current + previous) of archived resources → 410 Gone, answered by the proxy
 * (docs/09 §B2: tells search engines to drop the URL; pages themselves can't set a 410).
 * The set is small and re-read at most every 5 minutes per server instance.
 */
const TTL_MS = 5 * 60 * 1000;
let cached: { at: number; slugs: Set<string> } | null = null;
let loading: Promise<Set<string>> | null = null;

async function load(): Promise<Set<string>> {
  await connectDb();
  const docs = await Resource.find({ status: "archived" }, { slug: 1, previousSlugs: 1 }).lean();
  const slugs = new Set<string>();
  for (const d of docs) {
    slugs.add(d.slug);
    for (const s of d.previousSlugs ?? []) slugs.add(s);
  }
  return slugs;
}

/** True if `slug` belongs to an archived resource. Never throws: on a DB error the page decides. */
export async function isGoneSlug(slug: string): Promise<boolean> {
  try {
    if (!cached || Date.now() - cached.at > TTL_MS) {
      loading ??= load().finally(() => {
        loading = null;
      });
      cached = { at: Date.now(), slugs: await loading };
    }
    return cached.slugs.has(slug);
  } catch (err) {
    console.warn("gone-slug check skipped", err instanceof Error ? err.message : err);
    return false;
  }
}

/** Forget the cached set in this instance (admin archive / restore). */
export const resetGoneSlugs = () => {
  cached = null;
};

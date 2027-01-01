import { z } from "zod";

import { getSearchIndex } from "@/lib/search/load";
import { LANGS } from "@/shared/i18n/locales";

export const runtime = "nodejs";

const query = z.object({ lang: z.enum(LANGS) });

/**
 * GET /api/search-index?lang=ta|si|en (docs/16 N1) — compact JSON of everything published in that
 * medium, loaded by the search box on first focus (not on page load). Public and CDN-cached.
 */
export async function GET(request: Request) {
  const q = query.safeParse({ lang: new URL(request.url).searchParams.get("lang") });
  if (!q.success) return Response.json({ error: "Bad request" }, { status: 400 });
  return Response.json(await getSearchIndex(q.data.lang), {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

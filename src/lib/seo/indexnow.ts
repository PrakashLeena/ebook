import "server-only";

import { serverEnv } from "@/lib/env";
import { publicEnv } from "@/lib/env.public";
import { absoluteUrl } from "@/shared/urls";

/** Where the key is published for verification (src/app/indexnow-key.txt/route.ts). */
export const INDEXNOW_KEY_PATH = "/indexnow-key.txt";
const ENDPOINT = "https://api.indexnow.org/indexnow";

export type IndexNowResult = { skipped: true } | { skipped: false; status: number } | { skipped: false; error: string };

/**
 * Tell IndexNow engines (Bing, Yandex, Seznam…) that these paths changed (docs/09 §B8).
 * Optional: silently skipped when INDEXNOW_KEY is unset or the site URL is local. Never throws —
 * a failed ping must not fail the admin action. Google has no ping API; it re-reads the sitemap.
 */
export async function pingIndexNow(paths: string[]): Promise<IndexNowResult> {
  const key = serverEnv().INDEXNOW_KEY;
  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  const host = new URL(site).hostname;
  if (!key || paths.length === 0 || host === "localhost" || host === "127.0.0.1") return { skipped: true };

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation: absoluteUrl(site, INDEXNOW_KEY_PATH),
        urlList: [...new Set(paths)].slice(0, 10_000).map((p) => absoluteUrl(site, p)),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status !== 200 && res.status !== 202) console.warn(`IndexNow responded ${res.status}`);
    return { skipped: false, status: res.status };
  } catch (err) {
    console.warn("IndexNow ping failed", err instanceof Error ? err.message : err);
    return { skipped: false, error: err instanceof Error ? err.message : "failed" };
  }
}

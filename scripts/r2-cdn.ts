/**
 * docs/19 T5.4 — CDN + CORS for files.slbook.website (the public R2 bucket).
 *
 *   npm run r2:cdn -- --check            # read-only: current CORS rules + live headers of one PDF (2 requests)
 *   npm run r2:cdn -- --apply            # set the CORS rule (+ the Cloudflare cache rule if a token is set)
 *
 * CORS: GET/HEAD from the site (apex + www), `Range` allowed, Content-Range / Accept-Ranges /
 * Content-Length / ETag exposed — pdf.js range requests (fallback preview) need these.
 * Cache rule (Cloudflare Rulesets API; needs CLOUDFLARE_ZONE_ID + CLOUDFLARE_API_TOKEN with
 * Zone → Cache Rules → Edit): host files.* → eligible for cache, Edge TTL 1 month, browser TTL from
 * the object (our files are `immutable`). Without a token the exact settings are printed to set by hand.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const APPLY = process.argv.includes("--apply");

async function main() {
  const { GetBucketCorsCommand, PutBucketCorsCommand } = await import("@aws-sdk/client-s3");
  const { bucketName, getS3 } = await import("@/lib/r2/client");
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base || !site) throw new Error("NEXT_PUBLIC_R2_PUBLIC_BASE_URL and NEXT_PUBLIC_SITE_URL are required");
  const host = new URL(site).hostname.replace(/^www\./, "");
  const origins = [`https://${host}`, `https://www.${host}`];
  const filesHost = new URL(base).hostname;

  const rule = {
    AllowedOrigins: origins,
    AllowedMethods: ["GET", "HEAD"],
    AllowedHeaders: ["Range", "If-None-Match", "If-Modified-Since"],
    ExposeHeaders: ["Content-Range", "Accept-Ranges", "Content-Length", "ETag", "Content-Disposition"],
    MaxAgeSeconds: 86400,
  };

  const s3 = getS3();
  const Bucket = bucketName("public");
  try {
    const cur = await s3.send(new GetBucketCorsCommand({ Bucket }));
    console.info("Current CORS:", JSON.stringify(cur.CORSRules ?? [], null, 1));
  } catch (err) {
    console.info("Current CORS: none (or not readable with these keys) —", err instanceof Error ? err.name : err);
  }
  console.info("Wanted CORS:", JSON.stringify([rule], null, 1));

  // Live headers of one public PDF, twice (2nd should be a cache HIT), as the browser asks for a range.
  const { connectDb } = await import("@/lib/db/connect");
  const { Resource } = await import("@/lib/db/models");
  await connectDb();
  const one = await Resource.findOne({ bucket: "public", isPaid: false, status: "published", mime: "application/pdf" }, { r2Key: 1 }).lean();
  if (one) {
    const url = `${base}/${one.r2Key}`;
    for (const n of [1, 2]) {
      const t0 = Date.now();
      const res = await fetch(url, { headers: { Origin: origins[1]!, Range: "bytes=0-1023" } });
      const h = (k: string) => res.headers.get(k) ?? "—";
      console.info(
        `GET #${n} ${res.status} in ${Date.now() - t0} ms · cf-cache-status ${h("cf-cache-status")} · accept-ranges ${h("accept-ranges")} · content-range ${h("content-range")} · acao ${h("access-control-allow-origin")} · expose ${h("access-control-expose-headers")} · cache-control ${h("cache-control")} · disposition ${h("content-disposition")}`,
      );
      await res.arrayBuffer();
    }
  }

  const cacheRule = {
    description: "SL Book files: cache everything (docs/19 T5.4)",
    expression: `(http.host eq "${filesHost}")`,
    action: "set_cache_settings",
    action_parameters: {
      cache: true,
      edge_ttl: { mode: "override_origin", default: 2592000 },
      browser_ttl: { mode: "respect_origin" },
    },
    enabled: true,
  };

  if (!APPLY) {
    console.info("Check only — nothing changed. Cache rule to set (Cloudflare → Caching → Cache Rules):", JSON.stringify(cacheRule, null, 1));
    return;
  }

  await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [rule] } }));
  console.info("CORS rule set on", Bucket);

  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!zone || !token) {
    console.info("Cache rule NOT set (no CLOUDFLARE_ZONE_ID / CLOUDFLARE_API_TOKEN). Create it by hand:", JSON.stringify(cacheRule, null, 1));
    return;
  }
  const api = `https://api.cloudflare.com/client/v4/zones/${zone}/rulesets/phases/http_request_cache_settings/entrypoint`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const cur = await fetch(api, { headers });
  const rules: { description?: string }[] = cur.ok ? ((await cur.json()) as { result?: { rules?: { description?: string }[] } }).result?.rules ?? [] : [];
  const next = [...rules.filter((r) => r.description !== cacheRule.description), cacheRule];
  const put = await fetch(api, { method: "PUT", headers, body: JSON.stringify({ rules: next }) });
  console.info(put.ok ? "Cache rule set." : `Cache rule failed: ${put.status} ${await put.text()}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

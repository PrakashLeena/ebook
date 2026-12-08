/**
 * docs/18 S2 — add the website line to free PDFs that were uploaded before branding existed.
 *
 *   npm run brand:backfill -- --dry-run              # counts + sizes, test-brands a few in memory (no writes)
 *   npm run brand:backfill -- --dry-run --probe 10   # test-brand 10 (default 3)
 *   npm run brand:backfill -- --apply                # do it (asks nothing — run the dry run first)
 *   npm run brand:backfill -- --apply --limit 20     # at most 20 this run
 *   npm run brand:backfill -- --apply --id <id>      # one resource
 *
 * Per resource: original → private originals/{id}/{sha8}.pdf, branded copy → public at a new key
 * (new sha8 → new URL, CDN-cache safe), then r2Key / sizeBytes / sha256 / originalKey /
 * originalSha256 / brandStatus updated (only if r2Key is still what we read), then the old public
 * object is deleted. Downloads read r2Key from the DB on every request, so nothing points at the old
 * URL afterwards. Optional CDN purge of the old URLs: set CLOUDFLARE_ZONE_ID + CLOUDFLARE_API_TOKEN.
 * Idempotent: resources with brandStatus are skipped.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const has = (flag: string) => process.argv.includes(flag);
const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const APPLY = has("--apply");
const LIMIT = Number(arg("--limit") ?? 0) || undefined;
const PROBE = Number(arg("--probe") ?? 3);
const ONLY = arg("--id");

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

/** free/…/{sha8}-{part}.pdf → same folder, new sha8. */
function keyForFactory(oldKey: string, part: string) {
  const dir = oldKey.slice(0, oldKey.lastIndexOf("/"));
  return (sha: string) => `${dir}/${sha.slice(0, 8)}-${part}.pdf`;
}

async function purgeCdn(urls: string[]) {
  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!zone || !token || urls.length === 0) return false;
  for (let i = 0; i < urls.length; i += 30) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files: urls.slice(i, i + 30) }),
    });
    if (!res.ok) console.warn(`CDN purge responded ${res.status}`);
  }
  return true;
}

async function main() {
  const { Types } = await import("mongoose");
  const { connectDb } = await import("@/lib/db/connect");
  const { Resource, Subject } = await import("@/lib/db/models");
  const { trusted } = await import("@/lib/db/trusted");
  const { deleteObject, getObjectBytes } = await import("@/lib/r2/objects");
  const { publicObjectUrl } = await import("@/lib/r2/keys");
  const { brandPdf, BRAND_FOOTER, BrandSkip } = await import("@/lib/pdf/brand");
  const { brandMeta, paperLink, publishFreePdf, siteHost } = await import("@/lib/pdf/publishFree");

  const conn = await connectDb();
  console.info(`Database "${conn.connection.name}" — ${APPLY ? "APPLY" : "dry run"}; site ${siteHost()}`);

  const filter = {
    bucket: "public" as const,
    isPaid: false,
    format: "pdf" as const,
    brandStatus: trusted({ $exists: false }),
    ...(ONLY ? { _id: new Types.ObjectId(ONLY) } : {}),
  };
  const query = Resource.find(filter, {
    title: 1, slug: 1, medium: 1, subjectId: 1, year: 1, part: 1, r2Key: 1, sizeBytes: 1, status: 1,
  }).sort({ year: -1, _id: 1 });
  if (LIMIT) query.limit(LIMIT);
  const docs = await query.lean();
  const subjects = new Map(
    (await Subject.find({ _id: trusted({ $in: [...new Set(docs.map((d) => String(d.subjectId)))].map((id) => new Types.ObjectId(id)) }) }, { names: 1 }).lean()).map(
      (s) => [String(s._id), { en: s.names.en ?? "", ta: s.names.ta ?? "", si: s.names.si ?? "" }],
    ),
  );
  const total = docs.reduce((s, d) => s + d.sizeBytes, 0);
  const byStatus = docs.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.status]: (acc[d.status] ?? 0) + 1 }), {});
  console.info(`${docs.length} free PDF(s) without the website line, ${mb(total)} in total`, byStatus);

  const metaFor = (d: (typeof docs)[number]) =>
    brandMeta({
      title: { en: d.title.en ?? "", ta: d.title.ta ?? "", si: d.title.si ?? "" },
      medium: d.medium,
      subject: subjects.get(String(d.subjectId)) ?? { en: "", ta: "", si: "" },
      year: d.year,
      part: d.part,
    });

  if (!APPLY) {
    let before = 0;
    let after = 0;
    for (const d of docs.slice(0, PROBE)) {
      const bytes = await getObjectBytes("public", d.r2Key);
      try {
        const out = await brandPdf(bytes, { text: BRAND_FOOTER(siteHost()), url: paperLink(d.medium, d.slug), meta: metaFor(d) });
        before += bytes.byteLength;
        after += out.bytes.byteLength;
        console.info(`  probe ${d.slug}: ${out.pages} page(s), ${mb(bytes.byteLength)} → ${mb(out.bytes.byteLength)}`, out.placements);
      } catch (err) {
        console.info(`  probe ${d.slug}: SKIP (${err instanceof BrandSkip ? err.reason : String(err)}) — would be left as uploaded`);
      }
    }
    if (before) console.info(`Probe size change: ${mb(before)} → ${mb(after)} (${(((after - before) / before) * 100).toFixed(1)}%)`);
    console.info("Dry run — nothing was written. Re-run with --apply to brand them.");
    return;
  }

  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  const oldUrls: string[] = [];
  const counts: Record<string, number> = {};
  let failed = 0;
  for (const [i, d] of docs.entries()) {
    const id = String(d._id);
    try {
      const out = await publishFreePdf({
        id,
        source: { bucket: "public", key: d.r2Key },
        keyFor: keyForFactory(d.r2Key, d.part),
        medium: d.medium,
        slug: d.slug,
        meta: metaFor(d),
      });
      const res = await Resource.updateOne(
        { _id: d._id, r2Key: d.r2Key },
        {
          $set: {
            r2Key: out.key,
            sizeBytes: out.size,
            sha256: out.sha256,
            originalKey: out.originalKey,
            originalSha256: out.originalSha256,
            brandStatus: out.brandStatus,
            brandedAt: new Date(),
          },
        },
      );
      if (res.matchedCount === 0) {
        console.warn(`  ${d.slug}: changed meanwhile — skipped`);
        if (out.key !== d.r2Key) await deleteObject("public", out.key).catch(() => undefined);
        continue;
      }
      if (out.key !== d.r2Key) {
        await deleteObject("public", d.r2Key);
        if (base) oldUrls.push(publicObjectUrl(base, d.r2Key));
      }
      counts[out.brandStatus] = (counts[out.brandStatus] ?? 0) + 1;
      console.info(`  [${i + 1}/${docs.length}] ${d.slug}: ${out.brandStatus} ${mb(d.sizeBytes)} → ${mb(out.size)}${out.warning ? ` — ${out.warning}` : ""}`);
    } catch (err) {
      failed++;
      console.error(`  [${i + 1}/${docs.length}] ${d.slug}: FAILED`, err instanceof Error ? err.message : err);
    }
  }
  const purged = await purgeCdn(oldUrls);
  console.info("Done.", { ...counts, failed, cdnPurge: purged ? `${oldUrls.length} URL(s)` : "skipped (no CLOUDFLARE_ZONE_ID / CLOUDFLARE_API_TOKEN; old objects are deleted and no longer linked)" });
  console.info("Cached pages pick up the new sizes within their ISR window; downloads use the new file immediately.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

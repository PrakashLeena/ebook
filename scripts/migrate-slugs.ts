/**
 * Regenerate every resource slug in the docs/09 §B2 format and keep the old one (pre-launch).
 *
 *   npm run slugs:migrate -- --dry-run   # print what would change
 *   npm run slugs:migrate                # apply
 *
 * `2023-al-physics-past-paper-marking-scheme-ta` → `…-tamil-medium`. A resource that was ever
 * published keeps its old slug in `previousSlugs`, so the old URL 308-redirects to the new one.
 * Idempotent: a slug already in the new format is left alone. Also creates the new
 * previousSlugs index. Writes one audit row per changed resource.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { AuditLog, Category, Resource, Source, Subject } = await import("@/lib/db/models");
  const { buildFileName, buildSlug, slugBase, uniqueSlug } = await import("@/lib/i18n/labels");

  const conn = await connectDb();
  console.log(`Connected to database "${conn.connection.name}"${DRY_RUN ? " (dry run)" : ""}`);
  try {
    if (!DRY_RUN) await Resource.createIndexes();

    const [subjects, categories, sources] = await Promise.all([
      Subject.find({}, { slug: 1, names: 1 }).lean(),
      Category.find({}, { slug: 1, singular: 1 }).lean(),
      Source.find({}, { slug: 1, names: 1, type: 1 }).lean(),
    ]);
    const subj = new Map(subjects.map((s) => [String(s._id), s]));
    const cat = new Map(categories.map((c) => [String(c._id), c]));
    const src = new Map(sources.map((s) => [String(s._id), s]));
    const l3 = (v: { ta?: string | null; en?: string | null; si?: string | null } | null | undefined) => ({
      ta: v?.ta ?? "",
      en: v?.en ?? "",
      si: v?.si ?? "",
    });

    const docs = await Resource.find(
      {},
      { slug: 1, previousSlugs: 1, level: 1, medium: 1, subjectId: 1, categoryId: 1, sourceId: 1, year: 1, grade: 1, term: 1, part: 1, status: 1, publishedAt: 1 },
    ).lean();
    const claimed = new Set<string>(); // slugs given out in this run
    let changed = 0;
    let skipped = 0;

    for (const d of docs) {
      const s = subj.get(String(d.subjectId));
      const c = cat.get(String(d.categoryId));
      if (!s || !c) {
        console.warn(`skip ${d._id}: missing subject/category`);
        skipped++;
        continue;
      }
      const so = d.sourceId ? src.get(String(d.sourceId)) : undefined;
      const base = buildSlug({
        level: d.level,
        subject: { ...l3(s.names), slug: s.slug },
        category: { singular: l3(c.singular), slug: c.slug },
        year: d.year ?? undefined,
        grade: d.grade ?? undefined,
        term: (d.term ?? undefined) as 1 | 2 | 3 | undefined,
        source: so && { ...l3(so.names), slug: so.slug, isDoe: so.type === "doe" },
        part: d.part,
        medium: d.medium,
      });
      if (slugBase(d.slug) === base) continue;

      const previous = d.previousSlugs ?? [];
      const slug = await uniqueSlug(base, async (x) => {
        if (claimed.has(x)) return true;
        if (previous.includes(x)) return false; // coming back to an older slug of the same resource
        return Boolean(await Resource.exists({ $or: [{ slug: x }, { previousSlugs: x }] }));
      });
      claimed.add(slug);
      const wasPublic = d.status === "published" || d.publishedAt != null;
      const nextPrevious = [...new Set(wasPublic ? [...previous, d.slug] : previous)].filter((x) => x !== slug);
      console.log(`${d.slug}  →  ${slug}${wasPublic ? "  (old URL redirects)" : ""}`);
      changed++;
      if (DRY_RUN) continue;

      await Resource.updateOne(
        { _id: d._id },
        nextPrevious.length
          ? { $set: { slug, fileName: buildFileName(slug), previousSlugs: nextPrevious } }
          : { $set: { slug, fileName: buildFileName(slug) }, $unset: { previousSlugs: 1 } },
      );
      await AuditLog.create({
        action: "resource.slug-change",
        targetType: "resource",
        targetId: String(d._id),
        before: { slug: d.slug },
        after: { slug },
        ua: "scripts/migrate-slugs.ts",
      });
    }
    console.log(`${changed} slug(s) ${DRY_RUN ? "would change" : "changed"}, ${skipped} skipped, ${docs.length} resources checked.`);
    if (changed && !DRY_RUN) console.log(
        "Bump the `resource-slug-vN` cache key in src/lib/db/queries/resourcePage.ts and deploy: cached slug lookups survive deploys, so old URLs would not redirect until they expire (24 h).",
      );
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

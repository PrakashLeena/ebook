/**
 * docs/13 B2 — move every "elaboration-books" item into "elaborations" (format "pdf": they keep the
 * page-image reader), backfill `format: "pdf"` on all other resources, and build the new indexes.
 * Order on an existing database: `npm run seed -- --no-samples` (creates the elaborations
 * category) → this script → `npm run seed` (adds any new sample). Running the full seed first would
 * create the new-slug samples next to the old ones.
 *
 *   npm run migrate:elaborations             # dry run
 *   npm run migrate:elaborations -- --apply  # write
 *
 * Idempotent. Titles + slugs are regenerated (old slug → previousSlugs, 308). Audited per item.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const APPLY = process.argv.includes("--apply");

async function main() {
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { trusted } = await import("@/lib/db/trusted");
  const { migrationKit, RESOURCE_FIELDS } = await import("./lib/resource-migrate");
  const { recategoriseResource } = await import("./lib/resource-moves");

  const conn = await connectDb();
  console.log(`Database "${conn.connection.name}" — ${APPLY ? "APPLYING" : "dry run (add --apply to write)"}\n`);
  try {
    const kit = await migrationKit();
    const [books, elab] = await Promise.all([
      kit.Category.findOne({ slug: "elaboration-books" }, { _id: 1, active: 1 }).lean(),
      kit.Category.findOne({ slug: "elaborations" }, { _id: 1, active: 1, defaultPriceCents: 1 }).lean(),
    ]);
    if (!elab) throw new Error('No "elaborations" category: run `npm run seed` first.');
    console.log(`elaborations category: active=${elab.active}, default price Rs ${(elab.defaultPriceCents ?? 0) / 100}`);
    console.log(`elaboration-books category: ${books ? `active=${books.active}${books.active ? "  → retire (active: false)" : ""}` : "none"}\n`);

    const docs = books ? await kit.Resource.find({ categoryId: books._id }, RESOURCE_FIELDS).lean() : [];
    console.log(`elaboration-books items to move: ${docs.length}`);
    for (const d of docs) {
      console.log(`• ${String(d._id)}  ${d.slug}${d.sample ? "  [sample]" : ""} — ${d.isPaid ? `Paid Rs ${(d.priceCents ?? 0) / 100}` : "Free"}, ${d.status}`);
      await recategoriseResource(kit, d, "elaborations", APPLY);
    }

    const missing = await kit.Resource.countDocuments({ format: trusted({ $exists: false }) });
    console.log(`\nresources without a format (→ "pdf"): ${missing}`);
    if (APPLY) {
      if (books?.active) await kit.Category.updateOne({ _id: books._id }, { $set: { active: false } });
      if (missing) await kit.Resource.updateMany({ format: trusted({ $exists: false }) }, { $set: { format: "pdf" } });
      await kit.Resource.createIndexes();
      console.log("✓ elaboration-books retired, format backfilled, indexes built");
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

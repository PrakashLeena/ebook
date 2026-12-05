/**
 * docs/13 B1 — paper categories are always free. Lists resources in those categories that are
 * paid, and applies the owner's decision per item. Nothing is ever flipped without a decision.
 *
 *   npm run migrate:free-papers                                     # dry run: list + what each flag would do
 *   npm run migrate:free-papers -- --recategorise <id>=elaborations # move to a paid-allowed category (stays paid)
 *   npm run migrate:free-papers -- --make-free <id>                 # make free: copy to the public bucket
 *   …add --apply to write. Several flags may be combined.
 *
 * Re-categorising regenerates title + slug (old slug → previousSlugs, 308). Moving to
 * `elaborations` also sets part "full", format "pdf" and links the matching free past paper.
 * Making free copies the PDF to the public bucket (docs/04 §5), unsets price + page images and
 * deletes the private object. One audit row per change.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const argv = process.argv.slice(2);
const APPLY = argv.includes("--apply");
const values = (flag: string) => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]] : []));
const recategorise = new Map(values("--recategorise").map((v) => v.split("=") as [string, string]));
const makeFree = new Set(values("--make-free"));

async function main() {
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { ALWAYS_FREE_CATEGORY_SLUGS, isAlwaysFreeCategory } = await import("@/shared/categories");
  const { trusted } = await import("@/lib/db/trusted");
  const { migrationKit, RESOURCE_FIELDS } = await import("./lib/resource-migrate");
  const { recategoriseResource, makeResourceFree } = await import("./lib/resource-moves");

  const conn = await connectDb();
  console.log(`Database "${conn.connection.name}" — ${APPLY ? "APPLYING" : "dry run (add --apply to write)"}\n`);
  try {
    const kit = await migrationKit();
    const cats = await kit.Category.find({}, { slug: 1 }).lean();
    const freeIds = cats.filter((c) => isAlwaysFreeCategory(c.slug)).map((c) => c._id);
    const docs = await kit.Resource.find({ categoryId: trusted({ $in: freeIds }), isPaid: true }, RESOURCE_FIELDS).lean();
    const subjects = new Map((await kit.Subject.find({}, { slug: 1 }).lean()).map((s) => [String(s._id), s.slug]));
    const catSlug = new Map(cats.map((c) => [String(c._id), c.slug]));

    console.log(`Always-free categories: ${ALWAYS_FREE_CATEGORY_SLUGS.join(", ")}`);
    console.log(`Paid resources in them: ${docs.length}\n`);
    for (const d of docs) {
      const id = String(d._id);
      console.log(`• ${id}  ${d.slug}${d.sample ? "  [sample]" : ""}`);
      console.log(`    "${d.customTitle?.en || d.title.en}" — ${catSlug.get(String(d.categoryId))}, ${subjects.get(String(d.subjectId))}, ${d.level}/${d.medium}, ${d.year ?? "—"}, part ${d.part}, Rs ${(d.priceCents ?? 0) / 100}, ${d.status}`);
      const target = recategorise.get(id);
      if (target && makeFree.has(id)) throw new Error(`${id}: choose either --recategorise or --make-free`);
      if (target) {
        if (isAlwaysFreeCategory(target)) throw new Error(`${id}: ${target} is an always-free category`);
        await recategoriseResource(kit, d, target, APPLY);
      } else if (makeFree.has(id)) {
        await makeResourceFree(kit, d, APPLY);
      } else {
        console.log("    → no decision given (use --recategorise <id>=<category> or --make-free <id>)");
      }
    }
    for (const id of [...recategorise.keys(), ...makeFree]) {
      if (!docs.some((d) => String(d._id) === id)) console.warn(`! ${id} is not a paid resource in an always-free category — ignored`);
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

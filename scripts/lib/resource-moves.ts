/** Re-categorise / make-free steps for the migration scripts (see resource-migrate.ts). */
import type { Kit, MigrationDoc } from "./resource-migrate";

const UA = "scripts/migrate";

export async function recategoriseResource(kit: Kit, d: MigrationDoc, targetSlug: string, apply: boolean) {
  const target = await kit.Category.findOne({ slug: targetSlug }, { _id: 1 }).lean();
  if (!target) throw new Error(`Unknown category "${targetSlug}" (run npm run seed first?)`);
  const toElaborations = targetSlug === "elaborations";
  const part = toElaborations ? "full" : d.part;
  const next = await kit.relabel(d, { categoryId: target._id, part });
  const extra: Record<string, unknown> = {};
  if (toElaborations) {
    extra.format = "pdf";
    const paper = await kit.Resource.findOne(
      {
        subjectId: d.subjectId,
        medium: d.medium,
        year: d.year ?? undefined,
        part: "full",
        isPaid: false,
        categoryId: (await kit.Category.findOne({ slug: "past-papers" }, { _id: 1 }).lean())?._id,
      },
      { _id: 1, slug: 1 },
    ).lean();
    if (paper && d.year != null) extra.relatedPaperIds = [paper._id];
    console.log(`    related past paper: ${paper && d.year != null ? paper.slug : "(none found)"}`);
  }
  console.log(`    → re-categorise to ${targetSlug}${part !== d.part ? `, part ${d.part} → ${part}` : ""}; stays ${d.isPaid ? `Paid Rs ${(d.priceCents ?? 0) / 100}` : "Free"}`);
  console.log(`      title: "${next.title.en}"`);
  console.log(`      slug:  ${d.slug}${next.slug !== d.slug ? `  →  ${next.slug}  (old URL 308-redirects)` : "  (unchanged)"}`);
  if (!apply) return;
  await kit.Resource.updateOne(
    { _id: d._id },
    {
      $set: {
        categoryId: target._id,
        part,
        title: next.title,
        slug: next.slug,
        fileName: next.fileName,
        ...extra,
        ...(next.previousSlugs.length ? { previousSlugs: next.previousSlugs } : {}),
      },
      ...(next.previousSlugs.length ? {} : { $unset: { previousSlugs: 1 } }),
    },
  );
  await kit.auditRow(d, "resource.update", { categoryId: String(d.categoryId), part: d.part, slug: d.slug }, { categoryId: String(target._id), part, slug: next.slug, ...extra }, UA);
  console.log("      ✓ done");
}

export async function makeResourceFree(kit: Kit, d: MigrationDoc, apply: boolean) {
  const { freeKey } = await import("@/lib/r2/keys");
  const { copyObject, deleteObject, IMMUTABLE_CACHE } = await import("@/lib/r2/objects");
  const subject = await kit.Subject.findById(d.subjectId, { slug: 1 }).lean();
  if (!subject) throw new Error(`${d._id}: missing subject`);
  const key = freeKey({
    level: d.level,
    subjectSlug: subject.slug,
    medium: d.medium,
    year: d.year ?? undefined,
    grade: d.grade ?? undefined,
    sha256: d.sha256,
    part: d.part as Parameters<typeof freeKey>[0]["part"],
  });
  console.log(`    → make free: private/${d.r2Key} → public/${key}; price + page images removed`);
  if (!apply) return;
  await copyObject({ bucket: "private", key: d.r2Key }, { bucket: "public", key }, { contentType: d.mime, cacheControl: IMMUTABLE_CACHE });
  await kit.Resource.updateOne(
    { _id: d._id },
    {
      $set: { isPaid: false, bucket: "public", r2Key: key, watermark: false, pagesReady: false },
      $unset: { priceCents: 1, pagesPrefix: 1, pageCount: 1 },
    },
  );
  await deleteObject("private", d.r2Key).catch((e: unknown) => console.error("    old object delete failed", e));
  await kit.auditRow(d, "resource.paid-toggle", { isPaid: true, bucket: "private", priceCents: d.priceCents }, { isPaid: false, bucket: "public" }, UA);
  console.log("      ✓ done");
}

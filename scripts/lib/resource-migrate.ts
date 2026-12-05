/**
 * Shared steps for data migrations that move a resource to another category or make it free
 * (migrate:free-papers, migrate:elaborations). Each step regenerates the title and slug the same
 * way the admin does (old slug kept in previousSlugs → 308), and writes one audit row.
 *
 * The scripts run outside Next, so they cannot revalidate cached pages: pages refresh on their
 * ISR timer (≤ 1 h), or at once on the next deploy.
 */
import type { Types } from "mongoose";

type Doc = {
  _id: Types.ObjectId;
  slug: string;
  previousSlugs?: string[] | null;
  status: string;
  publishedAt?: Date | null;
  level: "al" | "ol" | "grade";
  medium: "ta" | "en" | "si";
  subjectId: Types.ObjectId;
  categoryId: Types.ObjectId;
  sourceId?: Types.ObjectId | null;
  year?: number | null;
  grade?: number | null;
  term?: number | null;
  part: string;
  isPaid: boolean;
  priceCents?: number | null;
  bucket: string;
  r2Key: string;
  sha256: string;
  mime: string;
  title: { en?: string | null };
};

export const RESOURCE_FIELDS = {
  slug: 1, previousSlugs: 1, status: 1, publishedAt: 1, level: 1, medium: 1, subjectId: 1, categoryId: 1, sourceId: 1,
  year: 1, grade: 1, term: 1, part: 1, isPaid: 1, priceCents: 1, bucket: 1, r2Key: 1, sha256: 1, mime: 1, title: 1,
  customTitle: 1, sample: 1, format: 1, relatedPaperIds: 1,
} as const;

const l3 = (v: { ta?: string | null; en?: string | null; si?: string | null } | null | undefined) => ({
  ta: v?.ta ?? "",
  en: v?.en ?? "",
  si: v?.si ?? "",
});

export async function migrationKit() {
  const { AuditLog, Category, Resource, Source, Subject } = await import("@/lib/db/models");
  const { buildFileName, generateLabels, slugBase, uniqueSlug } = await import("@/lib/i18n/labels");
  const { getLabelDictionary } = await import("@/lib/admin/labelDictionary");
  const { trusted } = await import("@/lib/db/trusted");
  const dict = await getLabelDictionary();

  /** New title + slug for `doc` with `changes` applied (slug kept when its base is unchanged). */
  async function relabel(doc: Doc, changes: { categoryId?: Types.ObjectId; part?: string }) {
    const [s, c, so] = await Promise.all([
      Subject.findById(doc.subjectId, { slug: 1, names: 1 }).lean(),
      Category.findById(changes.categoryId ?? doc.categoryId, { slug: 1, singular: 1 }).lean(),
      doc.sourceId ? Source.findById(doc.sourceId, { slug: 1, names: 1, type: 1 }).lean() : null,
    ]);
    if (!s || !c) throw new Error(`${doc._id}: missing subject/category`);
    const labels = generateLabels(
      {
        level: doc.level,
        subject: { ...l3(s.names), slug: s.slug },
        category: { singular: l3(c.singular), slug: c.slug },
        year: doc.year ?? undefined,
        grade: doc.grade ?? undefined,
        term: (doc.term ?? undefined) as 1 | 2 | 3 | undefined,
        source: so ? { ...l3(so.names), slug: so.slug, isDoe: so.type === "doe" } : undefined,
        part: (changes.part ?? doc.part) as Parameters<typeof generateLabels>[0]["part"],
        medium: doc.medium,
      },
      dict,
    );
    const previous = doc.previousSlugs ?? [];
    let slug = doc.slug;
    let previousSlugs = previous;
    if (slugBase(doc.slug) !== labels.slug) {
      slug = await uniqueSlug(labels.slug, async (x) =>
        previous.includes(x) ? false : Boolean(await Resource.exists(trusted({ $or: [{ slug: x }, { previousSlugs: x }] }))),
      );
      const wasPublic = doc.status === "published" || doc.publishedAt != null;
      previousSlugs = [...new Set(wasPublic ? [...previous, doc.slug] : previous)].filter((x) => x !== slug);
    }
    return { title: labels.title, slug, fileName: buildFileName(slug), previousSlugs, categorySlug: c.slug };
  }

  async function auditRow(doc: Doc, action: string, before: object, after: object, ua: string) {
    await AuditLog.create({ action, targetType: "resource", targetId: String(doc._id), before, after, ua });
  }

  return { Resource, Category, Subject, relabel, auditRow };
}

export type Kit = Awaited<ReturnType<typeof migrationKit>>;
export type MigrationDoc = Doc;

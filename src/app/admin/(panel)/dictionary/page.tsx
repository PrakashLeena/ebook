import { z } from "zod";

import { DictionaryRow } from "@/components/admin/DictionaryRow";
import { buttonClass, inputClass, PageTitle, TableWrap } from "@/components/admin/ui";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { DictionaryTerm, Resource } from "@/lib/db/models";
import { DICTIONARY_GROUPS } from "@/shared/i18n/locales";

const filtersSchema = z.object({
  group: z.enum(DICTIONARY_GROUPS).optional().catch(undefined),
  q: z.string().trim().max(60).optional().catch(undefined),
});

/** Count resources per value of one field (subjectId, categoryId, level, part…). */
async function countBy(field: string): Promise<Map<string, number>> {
  const rows = await Resource.aggregate<{ _id: unknown; n: number }>([
    { $match: { status: { $ne: "archived" } } },
    { $group: { _id: `$${field}`, n: { $sum: 1 } } },
  ]);
  return new Map(rows.filter((r) => r._id != null).map((r) => [String(r._id), r.n]));
}

/** /admin/dictionary — every L3 term, "used by N resources", save → regenerate titles. */
export default async function AdminDictionary({ searchParams }: PageProps<"/admin/dictionary">) {
  await requireAdminPage();
  const sp = await searchParams;
  const f = filtersSchema.parse({ group: sp.group || undefined, q: sp.q || undefined });

  await connectDb();
  const [terms, catalog, bySubject, byCategory, bySource, byLevel, byPart, byTerm, byGrade] = await Promise.all([
    DictionaryTerm.find(f.group ? { group: f.group } : {}).sort({ group: 1, key: 1 }).lean(),
    loadAdminCatalog(),
    countBy("subjectId"),
    countBy("categoryId"),
    countBy("sourceId"),
    countBy("level"),
    countBy("part"),
    countBy("term"),
    countBy("grade"),
  ]);
  const subjectId = new Map(catalog.subjects.map((s) => [`${s.level}:${s.slug}`, s.id]));
  const categoryId = new Map(catalog.categories.map((c) => [c.slug, c.id]));
  const sourceId = new Map(catalog.sources.map((s) => [s.slug, s.id]));

  const usedBy = (group: string, key: string): number | null => {
    switch (group) {
      case "subject":
        return bySubject.get(subjectId.get(key) ?? "") ?? 0;
      case "category":
        return byCategory.get(categoryId.get(key.split(":")[0]) ?? "") ?? 0;
      case "source":
        return bySource.get(sourceId.get(key) ?? "") ?? 0;
      case "level":
        return byLevel.get(key) ?? 0;
      case "part":
        return byPart.get(key) ?? 0;
      case "term":
        return byTerm.get(key.replace("term-", "")) ?? 0;
      case "misc":
        return key.startsWith("grade-") ? (byGrade.get(key.slice(6)) ?? 0) : null;
      default:
        return null;
    }
  };

  const q = f.q?.toLowerCase();
  const shown = terms.filter(
    (t) => !q || t.key.includes(q) || [t.value.en, t.value.si, t.value.ta].some((x) => x?.toLowerCase().includes(q)),
  );

  return (
    <div>
      <PageTitle title="Dictionary" />
      <p className="mb-3 text-sm text-ink-2">
        Fix any spelling here. Saving updates the subject / category / source name everywhere and regenerates the titles of the resources that use it.
      </p>
      <form className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4" method="get">
        <select name="group" defaultValue={f.group ?? ""} className={inputClass} aria-label="Group">
          <option value="">All groups</option>
          {DICTIONARY_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <input name="q" defaultValue={f.q} placeholder="Search" className={inputClass} />
        <button className={buttonClass}>Filter</button>
      </form>
      <TableWrap>
        <thead>
          <tr>
            <th>Term</th>
            <th>English</th>
            <th>Sinhala</th>
            <th>Tamil</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <DictionaryRow
              key={String(t._id)}
              id={String(t._id)}
              group={t.group}
              termKey={t.key}
              value={{ en: t.value.en ?? "", si: t.value.si ?? "", ta: t.value.ta ?? "" }}
              usedBy={usedBy(t.group, t.key)}
            />
          ))}
        </tbody>
      </TableWrap>
    </div>
  );
}

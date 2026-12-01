import "server-only";

import type { Catalog, CatalogPreset, CatalogSubject, ResourceStatRow } from "@/lib/db/queries";
import type { Lang } from "@/shared/i18n/locales";

import type { PackageStat } from "./PackageBuilder";
import type { PresetOption } from "./PresetChips";

/** Free, published past papers per subject × year — what a package ZIP would contain. */
export function packageProps(
  catalog: Catalog,
  stats: ResourceStatRow[],
  subjects: CatalogSubject[],
  presets: CatalogPreset[],
  lang: Lang,
): { subjects: { id: string; name: string }[]; presets: PresetOption[]; stats: PackageStat[] } {
  const pastPapers = catalog.categories.find((c) => c.slug === "past-papers");
  const ids = new Set(subjects.map((s) => s.id));
  const merged = new Map<string, PackageStat>();
  for (const r of stats) {
    if (!pastPapers || r.categoryId !== pastPapers.id || r.isPaid || r.year == null || !ids.has(r.subjectId)) continue;
    const key = `${r.subjectId}:${r.year}`;
    const prev = merged.get(key);
    merged.set(key, {
      subjectId: r.subjectId,
      year: r.year,
      files: (prev?.files ?? 0) + r.files,
      bytes: (prev?.bytes ?? 0) + r.bytes,
    });
  }
  return {
    subjects: subjects.map((s) => ({ id: s.id, name: s.names[lang] })),
    presets: presets.map((p) => ({ slug: p.slug, name: p.names[lang], subjectIds: p.subjectIds })),
    stats: [...merged.values()],
  };
}

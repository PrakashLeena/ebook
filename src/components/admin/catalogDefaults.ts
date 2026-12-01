import { LANGS, type L3 } from "@/shared/i18n/locales";
import type { CatalogEntity } from "@/lib/validation/admin.schema";

/** Defaults for "New …" in the catalog editor (plain module: used by server and client code). */
export function emptyEntity(entity: CatalogEntity): Record<string, unknown> {
  const names: L3 = { en: "", si: "", ta: "" };
  const common = { slug: "", names, order: 100, active: true };
  switch (entity) {
    case "subjects":
      return { ...common, level: "al", streams: [], grades: [], mediums: [...LANGS] };
    case "categories":
      return {
        ...common,
        singular: { en: "", si: "", ta: "" },
        levels: ["al"],
        streams: [],
        subjectIds: [],
        isDefault: false,
        supportsYearRange: false,
        defaultPaid: false,
      };
    case "sources":
      return { ...common, type: "school", showAsGradeChip: false };
    case "presets":
      return { ...common, level: "al", stream: "bio-maths", subjectIds: [] };
  }
}

import "server-only";

import type { Catalog } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { ELABORATIONS } from "@/shared/categories";
import type { Lang } from "@/shared/i18n/locales";
import { resourceUrl } from "@/shared/urls";
import type { ResourceFormat } from "@/shared/i18n/locales";

/** Elaboration sub-tabs (docs/14 R1): Notes = interactive HTML or PDF, Video = HTML animation + audio or MP4. */
export const ELAB_TYPES = ["notes", "video"] as const;
export type ElabType = (typeof ELAB_TYPES)[number];

export const elabTypeOf = (format: ResourceFormat): ElabType => (format === "html-video" || format === "mp4" ? "video" : "notes");

export const elaborationsCategory = (catalog: Catalog) => catalog.categories.find((c) => c.slug === ELABORATIONS);

/** Split one subject's resources into past-paper-section items and elaborations. */
export function splitSections(catalog: Catalog, resources: ResourceItem[]) {
  const elab = elaborationsCategory(catalog);
  const elaborations = elab ? resources.filter((r) => r.categoryId === elab.id) : [];
  const papers = elab ? resources.filter((r) => r.categoryId !== elab.id) : resources;
  return { papers, elaborations };
}

/** paperId → teaser of the (first) elaboration that explains it, for the paper cards' chip. */
export function elaborationLinks(elaborations: ResourceItem[], lang: Lang): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of elaborations) {
    for (const pid of e.relatedPaperIds ?? []) {
      if (!out.has(pid)) out.set(pid, resourceUrl({ slug: e.slug, medium: lang, isPaid: e.isPaid, elaboration: true }));
    }
  }
  return out;
}

/** The section URL with its (validated) query — the sign-in `next` and the canonical link. */
export function sectionPath(sectionHref: string, q: { type: ElabType; year?: number; explicitType?: boolean }): string {
  const p = new URLSearchParams();
  // `notes` is the default and is normally left out; a link that asked for it explicitly keeps it (docs/20 U5).
  if (q.type === "video" || q.explicitType) p.set("type", q.type);
  if (q.year != null) p.set("year", String(q.year));
  const s = p.toString();
  return s ? `${sectionHref}?${s}` : sectionHref;
}

/** `?type=` and `?year=` of the Elaborations section, validated (anything else → defaults). */
export function sectionQuery(query: Record<string, string | string[] | undefined>): { type: ElabType; year?: number; explicitType: boolean } {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const raw = one(query.type);
  const type = raw === "video" ? "video" : "notes";
  const y = Number(one(query.year));
  return { type, explicitType: raw === "video" || raw === "notes", year: Number.isInteger(y) && y >= 1990 && y <= 2100 ? y : undefined };
}

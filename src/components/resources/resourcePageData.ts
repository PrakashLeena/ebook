import "server-only";

import { getPaperPracticeSet } from "@/lib/db/queries/practice";
import { elaborationLinks, splitSections } from "@/lib/elaborations/section";
import { practiceUrl } from "@/shared/mcq";
import { notFound, permanentRedirect } from "next/navigation";

import type { Crumb } from "@/components/nav/Breadcrumbs";
import {
  type Catalog,
  type CatalogSubject,
  defaultCategoryFor,
  categoriesFor,
  findResourceBySlug,
  getCatalog,
  getRelatedResources,
  getResourceDetail,
  getSubjectResources,
  type RelatedResources,
  type ResourceDetail,
} from "@/lib/db/queries";
import { GRADE_LABEL, LEVEL_SHORT, STREAM } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import type { ResourceNames } from "@/lib/seo/resource";
import { canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";

export type ResourceSection = "paper" | "books" | "elaboration";

/** Which page family a resource belongs to (wrong family → 308). */
export const sectionOf = (hit: { isPaid: boolean; elaboration: boolean }): ResourceSection =>
  hit.elaboration ? "elaboration" : hit.isPaid ? "books" : "paper";

export type ResourcePageData = {
  lang: Lang;
  r: ResourceDetail;
  names: ResourceNames;
  rel: RelatedResources;
  catalog: Catalog;
  path: string;
  crumbs: Crumb[];
  /** Subject page on this resource's category tab ("← Back to Physics past papers"). */
  listHref: string;
  isDefaultCategory: boolean;
  /** Published MCQ Practice made from this paper (docs/18 S5). */
  practiceHref?: string;
  /** Teaser of an elaboration that explains this paper (docs/18 S6 description). */
  elaborationHref?: string;
};

/**
 * Resolve /[lang]/(paper|books|elaboration)/[slug] (docs/09 §B1–B2, docs/14 R2):
 * old slug, wrong language or wrong section → 308 to resourceUrl(); draft / unknown → 404.
 * Archived → 410 is answered by the proxy before this runs (src/lib/seo/gone.ts); if it slips
 * through (cache), it is a 404 here.
 */
export async function loadResourcePage(lang: Lang, slug: string, section: ResourceSection): Promise<ResourcePageData> {
  const hit = await findResourceBySlug(slug);
  if (!hit || hit.status !== "published") notFound();

  const path = resourceUrl(hit);
  if (hit.isPrevious || hit.medium !== lang || sectionOf(hit) !== section) permanentRedirect(path);

  const [r, catalog] = await Promise.all([getResourceDetail(hit.id, hit.subjectId), getCatalog()]);
  if (!r) notFound();
  const subject = catalog.subjects.find((s) => s.id === r.subjectId);
  const category = catalog.categories.find((c) => c.id === r.categoryId);
  if (!subject || !category) notFound();
  const source = r.sourceId ? catalog.sources.find((s) => s.id === r.sourceId) : undefined;
  const [rel, practice, subjectItems] = await Promise.all([
    getRelatedResources(r),
    section === "paper" ? getPaperPracticeSet(r.id) : null,
    section === "paper" ? getSubjectResources(r.subjectId, r.medium) : [], // cached list
  ]);
  const elaborationHref = elaborationLinks(splitSections(catalog, subjectItems).elaborations, lang).get(r.id);

  const stream = canonicalStream(subject);
  const defaultCat = defaultCategoryFor(categoriesFor(catalog, subject, stream), subject.level);
  const isDefaultCategory = defaultCat?.id === category.id;
  // Elaborations list in the subject's Elaborations section, never as a category tab.
  const listHref = hit.elaboration
    ? `${subjectUrl(lang, subject, { grade: r.grade })}/elaborations`
    : subjectUrl(lang, subject, { grade: r.grade, categorySlug: category.slug, isDefaultCategory });

  return {
    lang,
    r,
    names: { subject, category, source },
    rel,
    catalog,
    path,
    crumbs: resourceCrumbs(lang, subject, r, { label: category.names[lang], href: listHref }),
    listHref,
    isDefaultCategory,
    ...(practice ? { practiceHref: practiceUrl(practice.medium, practice.slug) } : {}),
    ...(elaborationHref ? { elaborationHref } : {}),
  };
}

/** Home › A/L › Bio/Maths › Physics › Past Papers (the hierarchy, not the store). */
function resourceCrumbs(lang: Lang, subject: CatalogSubject, r: ResourceDetail, categoryCrumb: Crumb): Crumb[] {
  const home = { label: t(lang, "home"), href: `/${lang}` };
  const subjectCrumb = { label: subject.names[lang], href: subjectUrl(lang, subject, { grade: r.grade }) };
  if (subject.level === "al") {
    const stream = canonicalStream(subject)!;
    return [
      home,
      { label: LEVEL_SHORT.al[lang], href: `/${lang}/al` },
      { label: STREAM[stream][lang], href: `/${lang}/al/${stream}` },
      subjectCrumb,
      categoryCrumb,
    ];
  }
  if (subject.level === "ol") return [home, { label: LEVEL_SHORT.ol[lang], href: `/${lang}/ol` }, subjectCrumb, categoryCrumb];
  const crumbs = [
    home,
    { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
    { label: GRADE_LABEL(r.grade ?? 6)[lang], href: `/${lang}/grade/${r.grade}` },
    subjectCrumb,
  ];
  return categoryCrumb.href === subjectCrumb.href ? crumbs : [...crumbs, categoryCrumb];
}

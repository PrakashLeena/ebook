import type { Metadata } from "next";

import { siteConfig } from "@/config/site";
import type { CatalogCategory, CatalogSubject } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { LANGS, type Lang, type Stream } from "@/shared/i18n/locales";
import { resourceUrl, subjectUrl } from "@/shared/urls";

import { subjectSeo } from "./catalogText";
import { collectionPage, type JsonLdNode } from "./jsonld";
import { pageMetadata } from "./pageMeta";

export type SubjectPageSeo = {
  metadata: Metadata;
  /** 2–3 sentence intro under the H1 (docs/08-seo.md §6). */
  intro: string;
  translatedIntro?: string;
  /** One small line of romanised searches (docs/08-seo.md §1). */
  alsoSearchedAs: string[];
  jsonLd: JsonLdNode;
};

/**
 * SEO for an A/L or O/L subject tab. Canonical: the subject's primary stream (shared subjects such
 * as ICT appear under several streams) and the base URL for the default tab; hreflang only for
 * mediums the subject is taught in; noindex when the tab has no papers (docs/08-seo.md §2).
 */
export function subjectPageSeo(o: {
  lang: Lang;
  subject: CatalogSubject;
  active: CatalogCategory;
  isDefault: boolean;
  resources: ResourceItem[];
  stream?: Stream;
}): SubjectPageSeo {
  const { lang, subject, active } = o;
  const inTab = o.resources.filter((r) => r.categoryId === active.id);
  const text = subjectSeo({ lang, subject, category: active, items: inTab, stream: o.stream });
  const url = (l: Lang) => subjectUrl(l, subject, { categorySlug: active.slug, isDefaultCategory: o.isDefault });
  const path = url(lang);

  return {
    metadata: pageMetadata({
      lang,
      title: text.title,
      description: text.description,
      path,
      langPaths: Object.fromEntries(LANGS.filter((l) => subject.mediums.includes(l)).map((l) => [l, url(l)])),
      keywords: text.keywords,
      level: subject.level,
      noindex: inTab.length === 0,
    }),
    intro: inTab.length > 0 ? text.intro : "",
    translatedIntro: inTab.length > 0 ? text.translatedIntro : undefined,
    alsoSearchedAs: text.alsoSearchedAs,
    jsonLd: collectionPage(
      siteConfig.url,
      { name: text.title, path, lang, level: subject.level },
      inTab.map((r) => ({
        name: r.customTitle?.[lang] || r.title[lang],
        path: resourceUrl({ slug: r.slug, medium: lang, isPaid: r.isPaid }),
        isFree: !r.isPaid,
        part: r.part,
      })),
    ),
  };
}

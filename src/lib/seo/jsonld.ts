/**
 * schema.org JSON-LD builders (docs/08-seo.md §5, docs/09 §B6). Pure — unit-tested for the
 * structure Google's Rich Results Test expects (tests/jsonld.test.ts).
 */
import type { Lang, Level } from "@/shared/i18n/locales";
import { absoluteUrl } from "@/shared/urls";
import { SITE_NAME } from "@/shared/brand";

export type JsonLdNode = Record<string, unknown>;

/** Safe inside <script>: "<" can't close the tag or open a comment. */
export const serializeJsonLd = (data: JsonLdNode | JsonLdNode[]) => JSON.stringify(data).replace(/</g, "\\u003c");

const EDUCATIONAL_LEVEL: Record<Level, string> = {
  al: "G.C.E. Advanced Level",
  ol: "G.C.E. Ordinary Level",
  grade: "Grades 6–10",
};

export function organization(site: string, contactEmail: string): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": absoluteUrl(site, "/#organization"),
    name: SITE_NAME,
    url: absoluteUrl(site, "/"),
    email: contactEmail,
    areaServed: "LK",
    availableLanguage: ["ta", "en", "si"],
  };
}

export function website(site: string): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl(site, "/#website"),
    name: SITE_NAME,
    url: absoluteUrl(site, "/"),
    inLanguage: ["ta", "en", "si"],
    publisher: { "@id": absoluteUrl(site, "/#organization") },
  };
}

/** Must match the visible breadcrumbs (label + href, in order). */
export function breadcrumbList(site: string, crumbs: { label: string; href: string }[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.label,
      item: absoluteUrl(site, c.href),
    })),
  };
}

export type LearningResourceInput = {
  name: string;
  path: string;
  lang: Lang;
  level: Level;
  /** "Past exam paper", "Marking scheme", "Model paper", "Short notes", … */
  resourceType: string;
  subject: string;
  datePublished?: string;
  pages?: number;
  image?: string;
  /** Elaborations (docs/14 R2): paid ones carry an Offer; HTML / video are not PDFs. */
  priceCents?: number;
  encodingFormat?: string;
};

export function learningResource(site: string, r: LearningResourceInput): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: r.name,
    url: absoluteUrl(site, r.path),
    inLanguage: r.lang,
    learningResourceType: r.resourceType,
    educationalLevel: EDUCATIONAL_LEVEL[r.level],
    about: { "@type": "Thing", name: r.subject },
    ...(r.datePublished ? { datePublished: r.datePublished.slice(0, 10) } : {}),
    isAccessibleForFree: !r.priceCents,
    encodingFormat: r.encodingFormat ?? "application/pdf",
    ...(r.priceCents
      ? {
          offers: {
            "@type": "Offer",
            price: (r.priceCents / 100).toFixed(2),
            priceCurrency: "LKR",
            availability: "https://schema.org/InStock",
            url: absoluteUrl(site, r.path),
          },
        }
      : {}),
    ...(r.pages ? { numberOfPages: r.pages } : {}),
    ...(r.image ? { image: r.image } : {}),
    provider: { "@type": "EducationalOrganization", name: SITE_NAME, url: absoluteUrl(site, "/") },
  };
}

export type BookInput = {
  name: string;
  path: string;
  lang: Lang;
  pages?: number;
  image?: string;
  priceCents: number;
  description?: string;
};

export function book(site: string, b: BookInput): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "Book",
    name: b.name,
    url: absoluteUrl(site, b.path),
    inLanguage: b.lang,
    bookFormat: "https://schema.org/EBook",
    ...(b.description ? { description: b.description } : {}),
    ...(b.pages ? { numberOfPages: b.pages } : {}),
    ...(b.image ? { image: b.image } : {}),
    offers: {
      "@type": "Offer",
      price: (b.priceCents / 100).toFixed(2),
      priceCurrency: "LKR",
      availability: "https://schema.org/InStock",
      url: absoluteUrl(site, b.path),
    },
  };
}

/** Subject / category pages: CollectionPage + ItemList of the files on the page (docs/08 §5). */
export function collectionPage(
  site: string,
  page: { name: string; path: string; lang: Lang; level: Level },
  items: { name: string; path: string; isFree: boolean; datePublished?: string }[],
): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.name,
    url: absoluteUrl(site, page.path),
    inLanguage: page.lang,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.slice(0, 100).map((it, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: absoluteUrl(site, it.path),
        item: {
          "@type": "DigitalDocument",
          name: it.name,
          url: absoluteUrl(site, it.path),
          inLanguage: page.lang,
          educationalLevel: EDUCATIONAL_LEVEL[page.level],
          isAccessibleForFree: it.isFree,
          encodingFormat: "application/pdf",
          ...(it.datePublished ? { datePublished: it.datePublished.slice(0, 10) } : {}),
        },
      })),
    },
  };
}

/** learningResourceType from the category / part. */
export function learningResourceType(categorySlug: string, part: string): string {
  if (part === "marking-scheme") return "Marking scheme";
  if (part === "answers") return "Answers";
  switch (categorySlug) {
    case "past-papers":
      return "Past exam paper";
    case "model-papers":
      return "Model paper";
    case "term-papers":
      return "Term test paper";
    case "short-notes":
      return "Short notes";
    case "elaboration-books":
      return "Elaboration book";
    case "elaborations":
      return "Elaboration";
    case "resource-books":
      return "Resource book";
    default:
      return "Exam paper";
  }
}

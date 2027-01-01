/**
 * schema.org JSON-LD builders (docs/08-seo.md §5, docs/09 §B6). Pure — unit-tested for the
 * structure Google's Rich Results Test expects (tests/jsonld.test.ts).
 */
import type { Lang, Level } from "@/shared/i18n/locales";
import { absoluteUrl } from "@/shared/urls";
import { countPapers } from "@/shared/papers";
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
    potentialAction: {
      "@type": "SearchAction",
      target: absoluteUrl(site, "/ta/search?q={search_term_string}"),
      "query-input": "required name=search_term_string",
    },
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
  dateModified?: string;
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
    ...(r.dateModified ? { dateModified: r.dateModified.slice(0, 10) } : {}),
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
  page: { name: string; path: string; lang: Lang; level: Level; dateModified?: string; quizzes?: boolean },
  items: { name: string; path: string; isFree: boolean; part?: string; datePublished?: string; dateModified?: string }[],
): JsonLdNode {
  // docs/18 S6 freshness: the list changed when its newest item did.
  const modified = page.dateModified ?? items.map((i) => i.dateModified ?? i.datePublished ?? "").reduce((a, b) => (a > b ? a : b), "");
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.name,
    url: absoluteUrl(site, page.path),
    inLanguage: page.lang,
    ...(modified ? { dateModified: modified.slice(0, 10) } : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: countPapers(items), // question papers; marking schemes are listed but not counted (docs/20 U1)
      itemListElement: items.slice(0, 100).map((it, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: absoluteUrl(site, it.path),
        item: {
          "@type": page.quizzes ? "Quiz" : "DigitalDocument",
          name: it.name,
          url: absoluteUrl(site, it.path),
          inLanguage: page.lang,
          educationalLevel: EDUCATIONAL_LEVEL[page.level],
          isAccessibleForFree: it.isFree,
          ...(page.quizzes ? { interactivityType: "active" } : { encodingFormat: "application/pdf" }),
          ...(it.datePublished ? { datePublished: it.datePublished.slice(0, 10) } : {}),
          ...(it.dateModified ? { dateModified: it.dateModified.slice(0, 10) } : {}),
        },
      })),
    },
  };
}

/**
 * docs/18 S6: an MCQ practice page as a schema.org Quiz. Never the answers — they are graded on
 * the server and only shown after submission, so the markup must not leak them either.
 */
export function quiz(
  site: string,
  q: { name: string; path: string; lang: Lang; level: Level; subject?: string; questionCount: number; durationSec: number; paperPath?: string; datePublished?: string; dateModified?: string },
): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "Quiz",
    name: q.name,
    url: absoluteUrl(site, q.path),
    inLanguage: q.lang,
    educationalLevel: EDUCATIONAL_LEVEL[q.level],
    learningResourceType: "Practice quiz",
    educationalUse: "Exam practice",
    interactivityType: "active",
    isAccessibleForFree: true,
    ...(q.subject ? { about: { "@type": "Thing", name: q.subject } } : {}),
    numberOfQuestions: q.questionCount,
    timeRequired: `PT${Math.max(1, Math.round(q.durationSec / 60))}M`,
    ...(q.paperPath ? { isBasedOn: absoluteUrl(site, q.paperPath) } : {}),
    ...(q.datePublished ? { datePublished: q.datePublished.slice(0, 10) } : {}),
    ...(q.dateModified ? { dateModified: q.dateModified.slice(0, 10) } : {}),
    provider: { "@type": "EducationalOrganization", name: SITE_NAME, url: absoluteUrl(site, "/") },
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

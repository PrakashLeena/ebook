import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Catalog, CatalogCategory, CatalogSource, CatalogSubject } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { relatedFrom, type ResourceDetail } from "@/lib/db/queries/resourcePage";
import { slugBase } from "@/shared/i18n/labels";
import { decide } from "@/lib/security/proxy-rules";
import {
  book,
  breadcrumbList,
  collectionPage,
  learningResource,
  organization,
  serializeJsonLd,
} from "@/lib/seo/jsonld";
import {
  aboutSentences,
  intentName,
  MAX_DESCRIPTION,
  MAX_TITLE,
  resourceDescription,
  resourceHreflang,
  resourceTitle,
} from "@/lib/seo/resource";
import { parseSitemapId, SITEMAP_CHUNK, sitemapChunk, sitemapEntries, sitemapIds } from "@/lib/seo/sitemap";
import { canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";

// ── fixtures ────────────────────────────────────────────────────────────────────────────────

const l3 = (en: string, si = `${en}-si`, ta = `${en}-ta`) => ({ en, si, ta });

const physics: CatalogSubject = {
  id: "s-phys",
  slug: "physics",
  level: "al",
  names: l3("Physics", "භෞතික විද්‍යාව", "பௌதிகவியல்"),
  streams: ["bio-maths"],
  grades: [],
  mediums: ["ta", "en", "si"],
  order: 0,
};
const ict: CatalogSubject = { ...physics, id: "s-ict", slug: "ict", names: l3("ICT"), streams: ["bio-maths", "tech", "commerce"], primaryStream: "tech" };
const maths7: CatalogSubject = { ...physics, id: "s-maths", slug: "maths", level: "grade", names: l3("Maths"), streams: [], grades: [7] };
const pastPapers: CatalogCategory = {
  id: "c-pp",
  slug: "past-papers",
  names: l3("Past Papers"),
  singular: l3("Past Paper"),
  levels: ["al", "ol"],
  streams: [],
  subjectIds: [],
  isDefault: true,
  supportsYearRange: true,
  order: 0,
};
const termPapers: CatalogCategory = { ...pastPapers, id: "c-tp", slug: "term-papers", names: l3("Term Papers"), singular: l3("Term Paper"), levels: ["grade"] };
const doe: CatalogSource = { id: "src-doe", slug: "doe", type: "doe", names: l3("Department of Examinations"), showAsGradeChip: false, order: 0 };
const western: CatalogSource = { ...doe, id: "src-wp", slug: "western-province", type: "province", names: l3("Western Province") };
const catalog: Catalog = { subjects: [physics, ict, maths7], categories: [pastPapers, termPapers], sources: [doe, western], presets: [] };

const item = (o: Partial<ResourceItem> & Pick<ResourceItem, "id" | "slug">): ResourceItem => ({
  categoryId: "c-pp",
  sourceId: "src-doe",
  year: 2023,
  part: "full",
  title: l3("t"),
  isPaid: false,
  sizeBytes: 1_200_000,
  mime: "application/pdf",
  format: "pdf",
  ...o,
});

const detail: ResourceDetail = {
  id: "r1",
  slug: "2023-al-physics-past-paper-marking-scheme-tamil-medium",
  level: "al",
  subjectId: "s-phys",
  medium: "ta",
  categoryId: "c-pp",
  sourceId: "src-doe",
  year: 2023,
  part: "marking-scheme",
  title: l3("2023 G.C.E. A/L Physics Past Paper – Marking Scheme", "si-title", "2023 க.பொ.த (உயர் தரம்) பௌதிகவியல் கடந்தகால வினாத்தாள் – புள்ளி வழங்கும் திட்டம்"),
  isPaid: false,
  sizeBytes: 1_250_000,
  pages: 6,
  mime: "application/pdf",
  format: "pdf",
  watermark: false,
  maxDownloads: 5,
  publishedAt: "2024-01-05T00:00:00.000Z",
};

// ── URLs & slugs ────────────────────────────────────────────────────────────────────────────

describe("resourceUrl / subjectUrl", () => {
  it("builds flat resource URLs in the medium's language", () => {
    expect(resourceUrl({ slug: "x-tamil-medium", medium: "ta", isPaid: false })).toBe("/ta/paper/x-tamil-medium");
    expect(resourceUrl({ slug: "y", medium: "en", isPaid: true })).toBe("/en/books/y");
  });

  it("uses the primary stream for shared A/L subjects and query chips for grades", () => {
    expect(canonicalStream(ict)).toBe("tech");
    expect(subjectUrl("si", ict)).toBe("/si/al/tech/ict");
    expect(subjectUrl("si", ict, { categorySlug: "model-papers" })).toBe("/si/al/tech/ict/model-papers");
    expect(subjectUrl("si", ict, { categorySlug: "past-papers", isDefaultCategory: true })).toBe("/si/al/tech/ict");
    expect(subjectUrl("ta", maths7, { grade: 7 })).toBe("/ta/grade/7/maths");
    expect(subjectUrl("ta", maths7, { grade: 7, categorySlug: "model-papers" })).toBe("/ta/grade/7/maths?category=model-papers");
  });

  it("strips uniqueness suffixes when comparing slugs", () => {
    expect(slugBase("2023-al-physics-past-paper-tamil-medium-2")).toBe("2023-al-physics-past-paper-tamil-medium");
    expect(slugBase("2023-al-physics-past-paper-tamil-medium")).toBe("2023-al-physics-past-paper-tamil-medium");
  });
});

// ── Related resources ───────────────────────────────────────────────────────────────────────

describe("relatedFrom", () => {
  const ta = [
    item({ id: "r1", slug: "a", part: "marking-scheme" }),
    item({ id: "r2", slug: "b", part: "part-1" }),
    item({ id: "r3", slug: "c", part: "part-2" }),
    item({ id: "r4", slug: "d", year: 2022, part: "part-1" }),
    item({ id: "r5", slug: "e", year: 2022, part: "marking-scheme" }),
    item({ id: "r6", slug: "f", year: 2016, part: "marking-scheme" }), // > 4 years away
    item({ id: "r7", slug: "g", year: 2023, part: "full", sourceId: "src-wp" }), // other source → not a sibling
  ];
  const si = [item({ id: "s1", slug: "si-ms", part: "marking-scheme" }), item({ id: "s2", slug: "si-p1", part: "part-1" })];

  const rel = relatedFrom(detail, { ta, si });

  it("finds the other parts of the same paper only", () => {
    expect(rel.siblings.map((s) => s.id)).toEqual(["r2", "r3"]);
  });

  it("finds the same part in other mediums (hreflang equivalents)", () => {
    expect(rel.otherMediums).toEqual([{ medium: "si", item: si[0] }]);
  });

  it("picks one resource per nearby year, preferring the same part", () => {
    expect(rel.nearbyYears.map((y) => y.id)).toEqual(["r5"]);
  });
});

// ── Titles, descriptions, hreflang ──────────────────────────────────────────────────────────

describe("resource SEO text", () => {
  const names = { subject: physics, category: pastPapers, source: doe };
  const rel = relatedFrom(detail, { ta: [item({ id: "r1", slug: "a", part: "marking-scheme" }), item({ id: "r2", slug: "b", part: "part-1" })] });

  it("writes an intent-first English title with the medium", () => {
    const en = { ...detail, medium: "en" as const };
    expect(intentName(en, names, "en")).toBe("2023 A/L Physics Marking Scheme");
    expect(resourceTitle(en, names, "en", "e-book").title).toBe("2023 A/L Physics Marking Scheme PDF – English Medium");
  });

  it("keeps every title and description within limits", () => {
    for (const lang of ["ta", "en", "si"] as const) {
      expect(resourceTitle(detail, names, lang, "e-book").title.length).toBeLessThanOrEqual(MAX_TITLE);
      expect(resourceDescription(detail, names, rel, lang).length).toBeLessThanOrEqual(MAX_DESCRIPTION);
    }
  });

  it("mentions the real facts and sibling parts", () => {
    const d = resourceDescription({ ...detail, medium: "en" }, names, rel, "en");
    expect(d).toContain("6 pages");
    expect(d).toContain("Part I");
    expect(aboutSentences(detail, names, rel, "en").join(" ")).toContain("Part I");
  });

  it("paid descriptions show the price", () => {
    const paid = { ...detail, medium: "en" as const, isPaid: true, priceCents: 35_000 };
    expect(resourceDescription(paid, names, rel, "en")).toContain("Rs. 350");
  });

  it("hreflang lists only existing equivalents; x-default prefers English", () => {
    expect(resourceHreflang("/ta/paper/a", "ta", [{ medium: "si", path: "/si/paper/b" }])).toEqual({
      "ta-LK": "/ta/paper/a",
      "si-LK": "/si/paper/b",
      "x-default": "/ta/paper/a",
    });
    expect(resourceHreflang("/ta/paper/a", "ta", [{ medium: "en", path: "/en/paper/c" }])["x-default"]).toBe("/en/paper/c");
  });
});

// ── JSON-LD (structure the Rich Results Test validates) ─────────────────────────────────────

describe("JSON-LD", () => {
  const site = "https://example.lk";

  it("LearningResource has the required fields", () => {
    const j = learningResource(site, {
      name: "2023 A/L Physics Marking Scheme",
      path: "/ta/paper/a",
      lang: "ta",
      level: "al",
      resourceType: "Marking scheme",
      subject: "Physics",
      datePublished: "2024-01-05T00:00:00.000Z",
      pages: 6,
    });
    expect(j).toMatchObject({
      "@context": "https://schema.org",
      "@type": "LearningResource",
      url: "https://example.lk/ta/paper/a",
      inLanguage: "ta",
      educationalLevel: "G.C.E. Advanced Level",
      isAccessibleForFree: true,
      encodingFormat: "application/pdf",
      numberOfPages: 6,
      datePublished: "2024-01-05",
    });
    expect(j.provider).toMatchObject({ "@type": "EducationalOrganization", name: "SL Book" });
  });

  it("Book has an Offer in LKR", () => {
    const j = book(site, { name: "Notes", path: "/en/books/n", lang: "en", priceCents: 35_000 });
    expect(j).toMatchObject({ "@type": "Book", bookFormat: "https://schema.org/EBook" });
    expect(j.offers).toEqual({
      "@type": "Offer",
      price: "350.00",
      priceCurrency: "LKR",
      availability: "https://schema.org/InStock",
      url: "https://example.lk/en/books/n",
    });
  });

  it("BreadcrumbList positions start at 1 with absolute item URLs", () => {
    const j = breadcrumbList(site, [
      { label: "Home", href: "/ta" },
      { label: "A/L", href: "/ta/al" },
    ]);
    expect(j.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://example.lk/ta" },
      { "@type": "ListItem", position: 2, name: "A/L", item: "https://example.lk/ta/al" },
    ]);
  });

  it("CollectionPage wraps an ItemList of DigitalDocuments", () => {
    const j = collectionPage(site, { name: "Physics", path: "/en/al/bio-maths/physics", lang: "en", level: "al" }, [
      { name: "Part I", path: "/en/paper/p1", isFree: true },
    ]);
    const list = j.mainEntity as { "@type": string; numberOfItems: number; itemListElement: { item: { "@type": string } }[] };
    expect(list["@type"]).toBe("ItemList");
    expect(list.numberOfItems).toBe(1);
    expect(list.itemListElement[0].item["@type"]).toBe("DigitalDocument");
  });

  it("serialises safely inside <script>", () => {
    const s = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(s).not.toContain("<");
    expect(JSON.parse(s).name).toBe("</script><script>alert(1)</script>");
    expect(organization(site, "info@annek.tech")).toMatchObject({ "@type": "EducationalOrganization", areaServed: "LK" });
  });
});

// ── Sitemap ─────────────────────────────────────────────────────────────────────────────────

describe("sitemap", () => {
  const res = (o: Partial<Parameters<typeof sitemapEntries>[0]["resources"][number]>) => ({
    slug: "x",
    medium: "ta" as const,
    isPaid: false,
    subjectId: "s-ict",
    categoryId: "c-pp",
    level: "al",
    year: 2023,
    sourceId: "src-doe",
    part: "full",
    updatedAt: "2024-02-01T00:00:00.000Z",
    ...o,
  });
  const data = {
    catalog,
    resources: [res({ slug: "ict-ta", medium: "ta" }), res({ slug: "ict-si", medium: "si" }), res({ slug: "ict-ta-ms", medium: "ta", part: "marking-scheme" })],
  };
  const entries = sitemapEntries(data);

  it("omits invalid slugs and missing records and includes populated practice sections", () => {
    const urls = sitemapEntries({ catalog, resources: [
      res({ slug: "bad/slug" }), res({ slug: "gone", subjectId: "missing" }), res({ slug: "old", categoryId: "missing" }),
    ], practice: [{ medium: "ta", subjectId: ict.id, slug: "ict-quiz", updatedAt: "2025-02-01T00:00:00Z" }] }).map((e) => e.path);
    expect(urls.some((p) => p.includes("/paper/"))).toBe(false);
    expect(urls).toContain("/ta/al/tech/ict/practice");
    expect(urls).not.toContain("/ta/al/tech/ict");
  });

  it("lists the canonical (primary-stream) subject URL only, and skips empty subjects", () => {
    const paths = entries.map((e) => e.path);
    expect(paths).toContain("/ta/al/tech/ict");
    expect(paths).not.toContain("/ta/al/bio-maths/ict");
    expect(paths).not.toContain("/ta/al/bio-maths/physics"); // no published papers
    expect(paths).toContain("/ta/paper/ict-ta");
  });

  it("includes the A/L and O/L past-paper hubs for every language", () => {
    const paths = entries.map((e) => e.path);
    for (const lang of ["ta", "en", "si"]) {
      expect(paths).toContain(`/${lang}/al/past-papers`);
      expect(paths).toContain(`/${lang}/ol/past-papers`);
    }
  });

  it("gives hreflang alternates only for equivalents that exist", () => {
    const ta = sitemapChunk(entries, "ta", 0, "https://example.lk");
    const page = ta.find((e) => e.url.endsWith("/ta/paper/ict-ta"));
    expect(page?.alternates?.languages).toEqual({
      "ta-LK": "https://example.lk/ta/paper/ict-ta",
      "si-LK": "https://example.lk/si/paper/ict-si",
    });
    const ms = ta.find((e) => e.url.endsWith("/ta/paper/ict-ta-ms"));
    expect(ms?.alternates).toBeUndefined(); // no marking scheme in other mediums
  });

  it("splits per language into chunks", () => {
    expect(sitemapIds(entries)).toEqual(["ta-0", "en-0", "si-0"]);
    const many = sitemapEntries({ catalog, resources: Array.from({ length: SITEMAP_CHUNK + 5 }, (_, i) => res({ slug: `p${i}`, year: 1990 + (i % 30) })) });
    expect(sitemapIds(many).filter((id) => id.startsWith("ta-"))).toEqual(["ta-0", "ta-1"]);
    expect(parseSitemapId("si-3")).toEqual({ lang: "si", chunk: 3 });
    expect(parseSitemapId("../x")).toBeNull();
  });

  it("lists elaboration teasers but never the Elaborations section or its category tab (docs/14 R2)", () => {
    const elab: CatalogCategory = { ...pastPapers, id: "c-elab", slug: "elaborations", names: l3("Elaborations"), singular: l3("Elaboration") };
    const withElab = sitemapEntries({
      catalog: { ...catalog, categories: [...catalog.categories, elab] },
      resources: [...data.resources, res({ slug: "ict-elab", categoryId: "c-elab", isPaid: true })],
    });
    const paths = withElab.map((e) => e.path);
    expect(paths).toContain("/ta/elaboration/ict-elab");
    expect(paths).not.toContain("/ta/books/ict-elab");
    expect(paths.some((p) => p.includes("/elaborations"))).toBe(false);
    expect(paths).not.toContain("/ta/books"); // the store lists no elaborations
  });
});

describe("sectionOf (paper / books / elaboration redirects)", () => {
  it("sends elaborations to their teaser, whatever the price", async () => {
    const { sectionOf } = await import("@/components/resources/resourcePageData");
    expect(sectionOf({ isPaid: false, elaboration: false })).toBe("paper");
    expect(sectionOf({ isPaid: true, elaboration: false })).toBe("books");
    expect(sectionOf({ isPaid: true, elaboration: true })).toBe("elaboration");
    expect(sectionOf({ isPaid: false, elaboration: true })).toBe("elaboration");
    expect(resourceUrl({ slug: "e", medium: "si", isPaid: true, elaboration: true })).toBe("/si/elaboration/e");
  });
});

// ── Proxy: 410 candidates ───────────────────────────────────────────────────────────────────

describe("proxy decide()", () => {
  it("routes resource pages to the gone check, nothing else", () => {
    expect(decide("/ta/paper/2023-al-physics-past-paper-tamil-medium")).toEqual({
      kind: "resource-page",
      slug: "2023-al-physics-past-paper-tamil-medium",
    });
    expect(decide("/en/books/notes").kind).toBe("resource-page");
    expect(decide("/en/books").kind).toBe("next");
    expect(decide("/en/paper/Bad_Slug").kind).toBe("next");
    expect(decide("/indexnow-key.txt").kind).toBe("next");
  });
});

// ── Admin revalidation + IndexNow ───────────────────────────────────────────────────────────

const revalidateTag = vi.fn();
const pingIndexNow = vi.fn(async (urls: string[]) => ({ skipped: true as const, urls }));
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock("@/lib/seo/indexnow", () => ({ pingIndexNow: (u: string[]) => pingIndexNow(u) }));
vi.mock("@/lib/seo/gone", () => ({ resetGoneSlugs: vi.fn() }));
vi.mock("@/lib/seo/yearHub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo/yearHub")>()),
  relatedHubPaths: async () => [],
}));

describe("revalidateResourcePages", () => {
  beforeEach(() => {
    revalidateTag.mockClear();
    pingIndexNow.mockClear();
  });

  it("refreshes the page, every slug lookup and the sitemap; pings new URLs", async () => {
    const { revalidateResourcePages } = await import("@/lib/admin/revalidate");
    await revalidateResourcePages([{ id: "r1", slugs: ["new", "old"], after: { slug: "new", medium: "ta", isPaid: false, status: "published" } }]);
    const tags = revalidateTag.mock.calls.map((c) => c[0]);
    expect(tags).toEqual(expect.arrayContaining(["resource:r1", "resource-slug:new", "resource-slug:old", "sitemap"]));
    expect(pingIndexNow).toHaveBeenCalledWith(["/ta/paper/new"]);
  });

  it("pings both URLs when a paid toggle moves the page, and the old URL on unpublish", async () => {
    const { revalidateResourcePages } = await import("@/lib/admin/revalidate");
    await revalidateResourcePages([
      { id: "r1", slugs: ["a"], before: { slug: "a", medium: "en", isPaid: false, status: "published" }, after: { slug: "a", medium: "en", isPaid: true, status: "published" } },
    ]);
    expect(pingIndexNow).toHaveBeenLastCalledWith(["/en/books/a", "/en/paper/a"]);
    await revalidateResourcePages([
      { id: "r2", slugs: ["b"], before: { slug: "b", medium: "si", isPaid: false, status: "published" }, after: { slug: "b", medium: "si", isPaid: false, status: "archived" } },
    ]);
    expect(pingIndexNow).toHaveBeenLastCalledWith(["/si/paper/b"]);
  });
});

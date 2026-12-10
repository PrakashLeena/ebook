import { describe, expect, it } from "vitest";

import { examYearKeywords } from "@/config/seo";
import type { Catalog, CatalogCategory, CatalogSubject } from "@/lib/db/queries/catalog";
import { isNewPaper, NEW_FOR_MS } from "@/lib/i18n/rowLabel";
import { quiz } from "@/lib/seo/jsonld";
import { MAX_DESCRIPTION } from "@/lib/seo/resource";
import { sitemapEntries } from "@/lib/seo/sitemap";
import { hubCategories, hubYearParam, yearHubDescription, yearHubPath, yearHubTitle } from "@/lib/seo/yearHub";

/** docs/18 S6: year hubs, freshness, Quiz JSON-LD, data-driven exam-year keywords. */
const l3 = (en: string) => ({ en, si: `${en}-si`, ta: `${en}-ta` });
const physics: CatalogSubject = { id: "s-phys", slug: "physics", level: "al", names: l3("Physics"), streams: ["bio-maths"], grades: [], mediums: ["ta", "en", "si"], order: 0 };
const maths7: CatalogSubject = { ...physics, id: "s-maths", slug: "maths", level: "grade", streams: [], grades: [7], names: l3("Maths") };
const pp: CatalogCategory = { id: "c-pp", slug: "past-papers", names: l3("Past Papers"), singular: l3("Past Paper"), levels: ["al", "ol"], streams: [], subjectIds: [], isDefault: true, supportsYearRange: true, order: 0 };
const tp: CatalogCategory = { ...pp, id: "c-tp", slug: "term-papers", levels: ["grade"] };
const notes: CatalogCategory = { ...pp, id: "c-sn", slug: "short-notes", levels: ["al", "grade"] };
const catalog: Catalog = { subjects: [physics, maths7], categories: [pp, tp, notes], sources: [], presets: [] };

const res = (o: Partial<Parameters<typeof sitemapEntries>[0]["resources"][number]>) => ({
  slug: "x",
  medium: "ta" as const,
  isPaid: false,
  subjectId: "s-phys",
  categoryId: "c-pp",
  level: "al",
  year: 2025,
  part: "full",
  updatedAt: "2026-03-01T00:00:00.000Z",
  ...o,
});

describe("year hub URLs", () => {
  it("accepts only 4-digit years in range", () => {
    expect(hubYearParam("2025")).toBe(2025);
    for (const bad of ["25", "20250", "abcd", "1889", "physics", "2025a"]) expect(hubYearParam(bad)).toBeNull();
  });
  it("builds hub and parent paths", () => {
    expect(yearHubPath("ta", { level: "al" }, 2025)).toBe("/ta/al/past-papers/2025");
    expect(yearHubPath("si", { level: "ol" })).toBe("/si/ol/past-papers");
    expect(yearHubPath("en", { level: "grade", grade: 7 }, 2024)).toBe("/en/grade/7/2024");
  });
  it("uses past papers for A/L–O/L and only always-free paper categories for grades", () => {
    expect(hubCategories(catalog, { level: "al" }).map((c) => c.slug)).toEqual(["past-papers"]);
    expect(hubCategories(catalog, { level: "grade", grade: 7 }).map((c) => c.slug)).toEqual(["term-papers"]);
  });
});

describe("year hub title + description", () => {
  it("leads with the year, then level, type, PDF and medium", () => {
    expect(yearHubTitle("en", { level: "al" }, 2025, "Tamil Medium")).toBe("2025 A/L Past Papers PDF — All Subjects, Tamil Medium");
    expect(yearHubTitle("en", { level: "grade", grade: 7 }, 2024, "English Medium")).toMatch(/^2024 Grade 7 Term Test Papers PDF/);
  });
  it("fits 155 characters however many subjects there are", () => {
    const many = Array.from({ length: 30 }, (_, i) => `Subject number ${i}`);
    for (const lang of ["ta", "en", "si"] as const) {
      const d = yearHubDescription(lang, { level: "al" }, 2025, [{ part: "full" }, { part: "marking-scheme" }], many);
      expect(d.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
      expect(d).toContain("2025");
    }
    expect(yearHubDescription("en", { level: "al" }, 2025, [{ part: "marking-scheme" }], ["Physics"])).toContain("marking schemes");
  });
});

describe("sitemap year hubs and practice pages", () => {
  const entries = sitemapEntries({
    catalog,
    resources: [
      res({ slug: "p25", year: 2025, updatedAt: "2026-03-05T00:00:00.000Z" }),
      res({ slug: "p25b", year: 2025, updatedAt: "2026-04-09T00:00:00.000Z" }),
      res({ slug: "p19", year: 2019 }),
      res({ slug: "paid", year: 2018, isPaid: true }),
      res({ slug: "notes", year: 2017, categoryId: "c-sn" }),
      res({ slug: "g7", year: 2024, level: "grade", grade: 7, subjectId: "s-maths", categoryId: "c-tp" }),
    ],
    practice: [{ slug: "2025-al-physics-mcq-ta", medium: "ta", updatedAt: "2026-05-01T00:00:00.000Z" }],
  });
  const ta = entries.filter((e) => e.lang === "ta");
  const paths = ta.map((e) => e.path);

  it("lists each year hub once, newest first, right after the home page", () => {
    expect(paths.slice(0, 4)).toEqual(["/ta", "/ta/al/past-papers/2025", "/ta/grade/7/2024", "/ta/al/past-papers/2019"]);
    expect(paths).not.toContain("/ta/al/past-papers/2018"); // paid only
    expect(paths).not.toContain("/ta/al/past-papers/2017"); // not a past paper
    expect(paths).not.toContain("/en/al/past-papers/2025"); // nothing in English
  });
  it("uses the newest file as lastmod and ranks recent years higher", () => {
    const hub = ta.find((e) => e.path === "/ta/al/past-papers/2025");
    expect(hub?.lastModified).toBe("2026-04-09T00:00:00.000Z");
    expect(hub?.priority).toBe(0.85);
    expect(ta.find((e) => e.path === "/ta/al/past-papers/2019")?.priority).toBe(0.7);
  });
  it("includes published practice pages and the practice hub", () => {
    expect(paths).toContain("/ta/practice/2025-al-physics-mcq-ta");
    expect(paths).toContain("/ta/practice");
    expect(entries.some((e) => e.path === "/en/practice")).toBe(false);
  });
});

describe("freshness", () => {
  it('"New" lasts 60 days from publishing', () => {
    const now = Date.parse("2026-06-01T00:00:00Z");
    expect(isNewPaper(new Date(now - NEW_FOR_MS + 60_000).toISOString(), now)).toBe(true);
    expect(isNewPaper(new Date(now - NEW_FOR_MS - 60_000).toISOString(), now)).toBe(false);
    expect(isNewPaper(undefined, now)).toBe(false);
  });
});

describe("Quiz JSON-LD", () => {
  it("describes the quiz without any answer", () => {
    const node = quiz("https://slbook.website", {
      name: "2025 A/L Physics MCQ",
      path: "/ta/practice/x",
      lang: "ta",
      level: "al",
      subject: "Physics",
      questionCount: 50,
      durationSec: 7200,
      paperPath: "/ta/paper/y",
      datePublished: "2026-05-01T10:00:00.000Z",
    });
    expect(node).toMatchObject({ "@type": "Quiz", numberOfQuestions: 50, timeRequired: "PT120M", isBasedOn: "https://slbook.website/ta/paper/y", datePublished: "2026-05-01" });
    expect(JSON.stringify(node)).not.toMatch(/acceptedAnswer|answer|explanation/i);
  });
});

describe("exam-year keywords come from the data", () => {
  it("uses the latest year present and the next exam year", () => {
    const kw = examYearKeywords({ level: "al", lang: "ta", years: [2019, 2025, 2023] });
    expect(kw.join(" | ")).toContain("2025 A/L past papers PDF");
    expect(kw.join(" | ")).toContain("A/L 2026 exam");
    expect(kw.join(" | ")).not.toContain("2024");
    expect(examYearKeywords({ level: "al", lang: "en", years: [] })).toEqual([]);
  });
});

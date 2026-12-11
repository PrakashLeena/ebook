import { describe, expect, it } from "vitest";

import { countsBySubject, yearRangeBySubject } from "@/lib/db/queries/resources";
import { subjectSeo } from "@/lib/seo/catalogText";
import { collectionPage } from "@/lib/seo/jsonld";
import { yearHubDescription } from "@/lib/seo/yearHub";
import { countPapers, isQuestionPaper } from "@/shared/papers";

/** docs/20 U1: "15 papers + 15 marking schemes" is 15 papers, not 30. ZIP bytes/files stay untouched. */
const row = (o: Partial<Parameters<typeof countsBySubject>[0][number]>) => ({ subjectId: "s1", categoryId: "c1", isPaid: false, files: 0, papers: 0, bytes: 0, ...o });

describe("paper counts exclude marking schemes and answers", () => {
  it("15 papers + 15 schemes → 15 (countsBySubject)", () => {
    const rows = [row({ year: 2020, files: 30, papers: 15, bytes: 3000 })];
    expect(countsBySubject(rows).get("s1")).toBe(15);
  });

  it("sums only papers across year rows and keeps files/bytes for the ZIP builder", () => {
    const rows = [row({ year: 2021, files: 2, papers: 1, bytes: 20 }), row({ year: 2022, files: 2, papers: 1, bytes: 20 }), row({ year: 2023, files: 1, papers: 0, bytes: 10 })];
    expect(countsBySubject(rows).get("s1")).toBe(2);
    expect(rows.reduce((n, r) => n + r.files, 0)).toBe(5);
    expect(rows.reduce((n, r) => n + r.bytes, 0)).toBe(50);
  });

  it("the year range is based on question papers (a scheme-only year does not extend it)", () => {
    const rows = [row({ year: 2015, files: 2, papers: 1 }), row({ year: 2024, files: 2, papers: 1 }), row({ year: 2025, files: 1, papers: 0 })];
    expect(yearRangeBySubject(rows).get("s1")).toEqual({ first: 2015, last: 2024 });
  });

  it("isQuestionPaper / countPapers", () => {
    expect(["full", "part-1", "part-2", "part-3"].every(isQuestionPaper)).toBe(true);
    expect(isQuestionPaper("marking-scheme")).toBe(false);
    expect(isQuestionPaper("answers")).toBe(false);
    expect(countPapers([{ part: "full" }, { part: "marking-scheme" }, { part: "part-1" }, { part: "part-2" }, { part: "answers" }])).toBe(3);
  });

  it("year-hub description counts papers only", () => {
    const items = [...Array(15).fill({ part: "full" }), ...Array(15).fill({ part: "marking-scheme" })];
    const text = yearHubDescription("en", { level: "al" }, 2020, items, ["Physics"]);
    expect(text).toContain("15");
    expect(text).not.toContain("30");
  });

  it("subject SEO count and JSON-LD numberOfItems count papers only", () => {
    const items = [...Array(3).fill({ part: "full", year: 2020 }), ...Array(3).fill({ part: "marking-scheme", year: 2020 })];
    const catalogSubject = { level: "al", slug: "physics", names: { ta: "இயற்பியல்", en: "Physics", si: "භෞතික විද්‍යාව" }, mediums: ["en"] };
    const category = { slug: "past-papers", names: { ta: "கடந்தகால", en: "Past Papers", si: "පසුගිය" } };
    const seo = subjectSeo({ lang: "en", subject: catalogSubject as never, category: category as never, items: items as never });
    expect(seo.description).toMatch(/\b3\b/);
    expect(seo.description).not.toMatch(/\b6\b/);
    const ld = collectionPage("https://x.test", { name: "n", path: "/p", lang: "en", level: "al" }, items.map((i, k) => ({ name: `n${k}`, path: `/p/${k}`, isFree: true, part: i.part }))) as unknown as { mainEntity: { numberOfItems: number } };
    expect(ld.mainEntity.numberOfItems).toBe(3);
  });
});

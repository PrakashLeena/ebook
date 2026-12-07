import { describe, expect, it } from "vitest";

import type { Catalog } from "@/lib/db/queries/catalog";
import { buildSearchIndex, type IndexResource } from "@/lib/search/build";
import { buildSearchEngine, groupResults } from "@/shared/search";

// docs/16 N1 / docs/15 P4: index contents and matching.
const sub = (id: string, slug: string, level: "al" | "ol" | "grade", names: { ta: string; en: string; si: string }, extra: object = {}) => ({
  id,
  slug,
  level,
  names,
  streams: level === "al" ? ["bio-maths"] : [],
  grades: level === "grade" ? [6, 7, 8] : [],
  mediums: ["ta", "en", "si"],
  order: 1,
  ...extra,
});
const catalog = {
  subjects: [
    sub("s-phy", "physics", "al", { ta: "பௌதிகவியல்", en: "Physics", si: "භෞතික විද්‍යාව" }),
    sub("s-cm", "combined-maths", "al", { ta: "இணைந்த கணிதம்", en: "Combined Maths", si: "සංයුක්ත ගණිතය" }),
    sub("s-m", "maths", "grade", { ta: "கணிதம்", en: "Maths", si: "ගණිතය" }),
  ],
  categories: [
    { id: "c-pp", slug: "past-papers", names: { ta: "கடந்தகால வினாத்தாள்கள்", en: "Past Papers", si: "පසුගිය ප්‍රශ්න පත්‍ර" } },
    { id: "c-term", slug: "term-papers", names: { ta: "தவணைப் பரீட்சை", en: "Term Test Papers", si: "වාර විභාග" } },
    { id: "c-el", slug: "elaborations", names: { ta: "விளக்கங்கள்", en: "Elaborations", si: "විවරණ" } },
  ],
  sources: [],
  presets: [],
} as unknown as Catalog;

let n = 0;
const res = (o: Partial<IndexResource> & Pick<IndexResource, "subjectId" | "categoryId" | "level" | "title">): IndexResource => ({
  id: `r${++n}`,
  slug: `slug-${n}`,
  status: "published",
  medium: "ta",
  isPaid: false,
  part: "full",
  format: "pdf",
  ...o,
});
const title = (en: string, ta = en) => ({ en, ta, si: en });
const resources: IndexResource[] = [
  res({ subjectId: "s-phy", categoryId: "c-pp", level: "al", year: 2021, title: title("2021 A/L Physics Past Paper", "2021 உயர் தர பௌதிகவியல் வினாத்தாள்") }),
  res({ subjectId: "s-phy", categoryId: "c-pp", level: "al", year: 2019, title: title("2019 A/L Physics Past Paper") }),
  res({ subjectId: "s-cm", categoryId: "c-pp", level: "al", year: 2019, title: title("2019 A/L Combined Maths Past Paper") }),
  res({ subjectId: "s-m", categoryId: "c-term", level: "grade", grade: 7, term: 2, year: 2023, title: title("Grade 7 Maths Term 2 2023") }),
  res({ subjectId: "s-phy", categoryId: "c-el", level: "al", year: 2021, isPaid: true, priceCents: 50000, format: "html-video", title: title("2021 Physics Elaboration Video") }),
  res({ subjectId: "s-phy", categoryId: "c-pp", level: "al", year: 2018, status: "draft", title: title("2018 A/L Physics DRAFT") }),
  res({ subjectId: "s-phy", categoryId: "c-pp", level: "al", year: 2017, status: "archived", title: title("2017 A/L Physics ARCHIVED") }),
  res({ subjectId: "s-phy", categoryId: "c-pp", level: "al", year: 2021, medium: "si", title: title("2021 Physics Sinhala") }),
];

const index = buildSearchIndex(catalog, resources, "ta");
const engine = buildSearchEngine(index);
const titles = (q: string) => engine.search(q).map((d) => d.t);

describe("search index", () => {
  it("contains only published items of this medium, plus subject pages", () => {
    const all = index.d.map((d) => d.t).join(" | ");
    expect(all).not.toContain("DRAFT");
    expect(all).not.toContain("ARCHIVED");
    expect(all).not.toContain("Sinhala");
    expect(index.d.filter((d) => d.g === "s").length).toBe(2 + 3); // 2 A/L subjects + maths × 3 grades
  });

  it("elaborations go to the teaser, with a price chip and the video kind", () => {
    const e = index.d.find((d) => d.g === "e")!;
    expect(e.u).toMatch(/^\/ta\/elaboration\//);
    expect(e.v).toBe("v");
    expect(e.c).toMatch(/500/);
    expect(index.d.find((d) => d.g === "p")!.c).toBe("free");
  });

  it("keeps subject keywords once per subject (small payload)", () => {
    expect(Object.keys(index.k).sort()).toEqual(["s-cm", "s-m", "s-phy"]);
    expect(JSON.stringify(index).length).toBeLessThan(20_000);
  });
});

describe("matching", () => {
  it('"physics 2021"', () => {
    expect(titles("physics 2021")[0]).toContain("2021");
    expect(titles("physics 2021")).not.toContain("2019 A/L Physics Past Paper");
  });
  it('"grade 7 maths term 2"', () => {
    expect(titles("grade 7 maths term 2")[0]).toBe("Grade 7 Maths Term 2 2023");
  });
  it('"பௌதிகவியல் 2021" (Tamil)', () => {
    expect(titles("பௌதிகவியல் 2021")).toContain("2021 உயர் தர பௌதிகவியல் வினாத்தாள்");
  });
  it('"bouthikaviyal" (Tanglish) and "bauthika vidyawa" (Singlish)', () => {
    expect(titles("bouthikaviyal").some((t) => t.includes("பௌதிகவியல்"))).toBe(true);
    expect(titles("bauthika vidyawa").length).toBeGreaterThan(0);
  });
  it('"combined maths 2019 tamil"', () => {
    expect(titles("combined maths 2019 tamil")[0]).toBe("2019 A/L Combined Maths Past Paper");
  });
  it("prefix and one typo", () => {
    expect(titles("phys").length).toBeGreaterThan(0);
    expect(titles("phisics 2019")).toContain("2019 A/L Physics Past Paper");
  });
  it("groups results, max 8 per group", () => {
    const groups = groupResults(engine.search("physics"), 8);
    expect(groups.map((g) => g.group)).toEqual(["p", "e", "s"]);
    expect(groups.every((g) => g.items.length <= 8)).toBe(true);
  });
  it("empty query → nothing", () => {
    expect(engine.search("   ")).toEqual([]);
  });
});

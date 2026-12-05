import { describe, expect, it } from "vitest";

import {
  CATEGORIES,
  findCategory,
  findSource,
  findSubject,
  SOURCES,
  SUBJECTS,
  type CategoryDef,
  type SourceDef,
  type SubjectDef,
} from "@/shared/i18n/dictionary";
import {
  MEDIUM_SLUG_WORD,
  buildFileName,
  categorySlugToken,
  generateLabels,
  toAsciiSlug,
  uniqueSlug,
  type LabelInput,
} from "@/shared/i18n/labels";
import { LANGS, OL_GRADE, PARTS, TERMS, type Lang, type Part } from "@/shared/i18n/locales";

const subj = (level: SubjectDef["level"], slug: string) => {
  const s = findSubject(level, slug);
  if (!s) throw new Error(`missing subject ${level}:${slug}`);
  return { ...s.names, slug: s.slug };
};
const cat = (slug: string) => {
  const c = findCategory(slug);
  if (!c) throw new Error(`missing category ${slug}`);
  return { singular: c.singular, slug: c.slug };
};
const src = (slug: string) => {
  const s = findSource(slug);
  if (!s) throw new Error(`missing source ${slug}`);
  return { ...s.names, slug: s.slug, isDoe: s.type === "doe" };
};

describe("label generator — spec examples (§3)", () => {
  it("A/L physics past paper marking scheme (DoE)", () => {
    const labels = generateLabels({
      level: "al",
      subject: subj("al", "physics"),
      category: cat("past-papers"),
      year: 2023,
      source: src("doe"),
      part: "marking-scheme",
      medium: "ta",
    });
    expect(labels.title.en).toBe("2023 G.C.E. A/L Physics Past Paper – Marking Scheme");
    expect(labels.title.si).toBe("2023 අ.පො.ස. (උසස් පෙළ) භෞතික විද්‍යාව පසුගිය ප්‍රශ්න පත්‍රය – ලකුණු දීමේ පටිපාටිය");
    expect(labels.title.ta).toBe("2023 க.பொ.த (உயர் தரம்) பௌதிகவியல் கடந்தகால வினாத்தாள் – புள்ளி வழங்கும் திட்டம்");
    expect(labels.slug).toBe("2023-al-physics-past-paper-marking-scheme-tamil-medium");
    expect(labels.fileName).toBe("SL-Book_2023-al-physics-past-paper-marking-scheme-tamil-medium.pdf");
  });

  it("Grade 7 maths term 2, Western Province, 2024", () => {
    const labels = generateLabels({
      level: "grade",
      subject: subj("grade", "maths"),
      category: cat("term-papers"),
      grade: 7,
      term: 2,
      source: src("western-province"),
      year: 2024,
      part: "full",
      medium: "si",
    });
    expect(labels.title.en).toBe("Grade 7 Mathematics – Term 2 – Western Province (2024)");
    expect(labels.title.si).toBe("7 ශ්‍රේණිය ගණිතය – දෙවන වාරය – බස්නාහිර පළාත (2024)");
    expect(labels.title.ta).toBe("தரம் 7 கணிதம் – இரண்டாம் தவணை – மேல் மாகாணம் (2024)");
    expect(labels.slug).toBe("2024-grade-7-maths-term-2-western-province-sinhala-medium");
  });

  it("shows a non-DoE source in brackets and omits the full part", () => {
    const { title, slug } = generateLabels({
      level: "al",
      subject: subj("al", "chemistry"),
      category: cat("school-papers"),
      year: 2022,
      source: src("royal-college"),
      part: "full",
      medium: "en",
    });
    expect(title.en).toBe("2022 G.C.E. A/L Chemistry School Paper (Royal College)");
    expect(slug).toBe("2022-al-chemistry-school-paper-royal-college-english-medium");
  });

  it("handles missing year and source", () => {
    const { title, slug } = generateLabels({
      level: "ol",
      subject: subj("ol", "maths"),
      category: cat("short-notes"),
      part: "full",
      medium: "en",
    });
    expect(title.en).toBe("G.C.E. O/L Mathematics Short Notes");
    expect(slug).toBe("ol-maths-short-notes-english-medium");
  });

  it("supports O/L Grade 11 term papers", () => {
    const { title, slug } = generateLabels({
      level: "ol",
      subject: subj("ol", "science"),
      category: cat("term-papers"),
      grade: OL_GRADE,
      term: 3,
      year: 2024,
      part: "part-1",
      medium: "ta",
    });
    expect(title.en).toBe("2024 G.C.E. O/L Science Term Test Paper – Term 3 – Part I");
    expect(slug).toBe("2024-ol-science-term-paper-term-3-part-1-tamil-medium");
  });
});

describe("helpers", () => {
  it("singularises category slug tokens", () => {
    expect(categorySlugToken("past-papers")).toBe("past-paper");
    expect(categorySlugToken("elaboration-books")).toBe("elaboration-book");
    expect(categorySlugToken("elaborations")).toBe("elaboration");
    expect(categorySlugToken("short-notes")).toBe("short-notes");
  });

  it("makes ASCII slugs", () => {
    expect(toAsciiSlug("  Grade 7 – Maths & Science!! ")).toBe("grade-7-maths-science");
    expect(toAsciiSlug("ගණිතය")).toBe("");
  });

  it("dedupes slugs with -2, -3", async () => {
    const taken = new Set(["a", "a-2"]);
    expect(await uniqueSlug("a", (s) => taken.has(s))).toBe("a-3");
    expect(await uniqueSlug("b", (s) => taken.has(s))).toBe("b");
  });

  it("builds ASCII file names", () => {
    expect(buildFileName("x-y")).toBe("SL-Book_x-y.pdf");
    expect(buildFileName("x-y", "zip")).toBe("SL-Book_x-y.zip");
  });
});

/** Every subject × category × part × source × medium combination the seed data allows. */
function* allCombinations(): Generator<LabelInput> {
  const sampleSources: (SourceDef | undefined)[] = [
    undefined,
    SOURCES.find((s) => s.type === "doe"),
    SOURCES.find((s) => s.type === "province"),
    SOURCES.find((s) => s.type === "school"),
  ];
  for (const subject of SUBJECTS) {
    const categories = CATEGORIES.filter((c: CategoryDef) => c.levels.includes(subject.level));
    const mediums: readonly Lang[] = subject.mediums ?? LANGS;
    const grades = subject.level === "grade" ? (subject.grades ?? []) : subject.level === "ol" ? [undefined, OL_GRADE] : [undefined];
    for (const category of categories)
      for (const part of PARTS as readonly Part[])
        for (const source of sampleSources)
          for (const medium of mediums)
            for (const grade of grades)
              // Grade 11 under O/L is only valid with a term (enforced by the Resource model).
              for (const term of grade == null ? [undefined] : subject.level === "ol" ? TERMS : [undefined, ...TERMS])
                for (const year of term === 1 ? [undefined] : [2024])
                  yield {
                    level: subject.level,
                    subject: { ...subject.names, slug: subject.slug },
                    category: { singular: category.singular, slug: category.slug },
                    grade,
                    term,
                    year,
                    part,
                    medium,
                    source: source && { ...source.names, slug: source.slug, isDoe: source.type === "doe" },
                  };
  }
}

describe("every seed combination", () => {
  it("produces clean titles, ASCII slugs and file names", () => {
    let count = 0;
    const problems: string[] = [];
    for (const input of allCombinations()) {
      count++;
      const { title, slug, fileName } = generateLabels(input);
      for (const lang of LANGS) {
        const s = title[lang];
        if (!s) problems.push(`empty ${lang} title for ${slug}`);
        if (/\s{2,}/.test(s)) problems.push(`double space: ${s}`);
        if (s !== s.trim()) problems.push(`untrimmed: "${s}"`);
        if (/^[–-]|[–-]$|– –|–\s*\(|\(\s*\)/.test(s)) problems.push(`dangling dash/bracket: ${s}`);
        if (s.includes("undefined") || s.includes("null")) problems.push(`leaked value: ${s}`);
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) problems.push(`bad slug: ${slug}`);
      if (!slug.endsWith(`-${MEDIUM_SLUG_WORD[input.medium]}-medium`)) problems.push(`slug missing medium: ${slug}`);
      if (!/^SL-Book_[a-z0-9-]+\.pdf$/.test(fileName)) problems.push(`bad fileName: ${fileName}`);
      if (problems.length > 20) break;
    }
    expect(problems).toEqual([]);
    expect(count).toBeGreaterThan(1000);
  }, 30_000); // exhaustive: tens of thousands of combinations

  it("gives distinct slugs for distinct inputs within a subject", () => {
    const seen = new Map<string, string>();
    for (const input of allCombinations()) {
      const key = JSON.stringify([
        input.level,
        input.subject.slug,
        input.category.slug,
        input.part,
        input.medium,
        input.grade,
        input.term,
        input.year,
        input.source && !input.source.isDoe ? input.source.slug : null,
      ]);
      const slug = generateLabels(input).slug;
      const prev = seen.get(slug);
      if (prev && prev !== key) throw new Error(`slug collision ${slug}: ${prev} vs ${key}`);
      seen.set(slug, key);
    }
  }, 30_000);
});

describe("dictionary integrity", () => {
  it("has unique subject slugs per level and full L3 names", () => {
    const keys = new Set<string>();
    for (const s of SUBJECTS) {
      const key = `${s.level}:${s.slug}`;
      expect(keys.has(key), key).toBe(false);
      keys.add(key);
      for (const lang of LANGS) expect(s.names[lang].trim(), `${key}.${lang}`).not.toBe("");
      if (s.level === "al") {
        expect(s.streams?.length, key).toBeGreaterThan(0);
        if (s.primaryStream) expect(s.streams).toContain(s.primaryStream);
      }
    }
  });

  it("covers the required sources", () => {
    for (const slug of [
      "doe",
      "fwc-thondamanaru",
      "university-of-moratuwa",
      "royal-college",
      "visakha-vidyalaya",
      "ananda-college",
      "nalanda-college",
      "jaffna-hindu-college",
    ]) {
      expect(findSource(slug), slug).toBeDefined();
    }
    expect(SOURCES.filter((s) => s.type === "province")).toHaveLength(9);
  });
});

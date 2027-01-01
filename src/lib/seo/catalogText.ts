/**
 * Catalog-page SEO text from dictionary terms + real counts (docs/08-seo.md §2, §6). Pure.
 */
import {
  COMMERCIAL_KEYWORDS,
  examYearKeywords,
  GLOBAL_KEYWORDS,
  gradeKeywords,
  LEVEL_KEYWORDS,
  metaKeywords,
  pick,
  romanisedFor,
  SPECIAL_KEYWORDS,
  STREAM_KEYWORDS,
  SUBJECT_KEYWORDS,
  subjectKeywords,
} from "@/config/seo";
import type { CatalogCategory, CatalogSubject } from "@/lib/db/queries/catalog";
import { LEVEL_SHORT, MEDIUM_LABEL, STREAM } from "@/shared/i18n/dictionary";
import type { Lang, Stream } from "@/shared/i18n/locales";
import { countPapers } from "@/shared/papers";
import { t, tf } from "@/shared/i18n/ui";

type Item = { year?: number; part: string };

const yearSpan = (items: Item[]) => {
  const years = items.map((i) => i.year).filter((y): y is number => y != null);
  if (years.length === 0) return { years: [] as number[], label: "" };
  const min = Math.min(...years);
  const max = Math.max(...years);
  return { years, label: min === max ? ` (${min})` : ` (${min}–${max})` };
};

export const medium = (lang: Lang) => MEDIUM_LABEL[lang][lang];

/** A/L and O/L subject / category tab. */
export function subjectSeo(o: { lang: Lang; subject: CatalogSubject; category: CatalogCategory; items: Item[]; stream?: Stream }) {
  const { lang, subject, category, items } = o;
  const second = lang === "ta" ? "en" : "ta";
  const level = LEVEL_SHORT[subject.level][lang];
  const { years, label } = yearSpan(items);
  const markingSchemes = items.some((i) => i.part === "marking-scheme") ? t(lang, "seoWithMarkingSchemes") : "";
  const vars = {
    level,
    subject: subject.names[lang],
    category: category.names[lang],
    medium: medium(lang),
    count: countPapers(items),
    years: label,
    markingSchemes,
  };
  const set = SUBJECT_KEYWORDS[`${subject.level}:${subject.slug}`] ?? SPECIAL_KEYWORDS[category.slug];
  return {
    title: tf(lang, "seoTitleSubject", vars),
    description: tf(lang, "seoDescSubject", vars),
    intro: tf(lang, "subjectIntro", vars),
    translatedIntro: lang === "si" ? undefined :
      tf(second, "subjectIntro", {
        ...vars, level: LEVEL_SHORT[subject.level][second], subject: subject.names[second],
        category: category.names[second], medium: MEDIUM_LABEL[lang][second],
        markingSchemes: markingSchemes ? t(second, "seoWithMarkingSchemes") : "",
      }),
    keywords: metaKeywords(
      subjectKeywords({ level: subject.level, subject: subject.names, lang, categories: [category.names], years }),
      pick(set, lang, 4),
      pick(SPECIAL_KEYWORDS[category.slug], lang, 2),
      pick(o.stream ? STREAM_KEYWORDS[o.stream] : LEVEL_KEYWORDS[subject.level], lang, 2),
    ),
    alsoSearchedAs: romanisedFor(set, lang),
  };
}

/** Grade × subject page. */
export function gradeSubjectSeo(o: { lang: Lang; grade: number; subject: CatalogSubject; count: number; sources: string[]; sourceNamesEn: string[] }) {
  const { lang, grade, subject } = o;
  const sources = o.sources.length ? tf(lang, "seoFromSources", { sources: o.sources.slice(0, 4).join(", ") }) : "";
  const vars = { grade, subject: subject.names[lang], medium: medium(lang), count: o.count, sources };
  const kw = gradeKeywords({
    grade,
    subject: { ...subject.names, slug: subject.slug },
    lang,
    sources: o.sourceNamesEn.map((en) => ({ en, ta: en, si: en })),
  });
  return {
    title: tf(lang, "seoTitleGradeSubject", vars),
    description: tf(lang, "seoDescGradeSubject", vars),
    keywords: metaKeywords(kw, pick(LEVEL_KEYWORDS.grade, lang, 2)),
    alsoSearchedAs: kw.filter((k) => /wasara|tharam/i.test(k)).filter((k) => (lang === "si" ? /wasara/i : lang === "ta" ? /tharam/i : /$^/).test(k)),
  };
}

export const streamSeo = (lang: Lang, stream: Stream, subjects: string[]) => ({
  title: tf(lang, "seoTitleStream", { stream: STREAM[stream][lang], medium: medium(lang) }),
  description: tf(lang, "seoDescStream", { stream: STREAM[stream][lang], medium: medium(lang), subjects: subjects.slice(0, 8).join(", ") }),
  keywords: metaKeywords(pick(STREAM_KEYWORDS[stream], lang, 5), pick(LEVEL_KEYWORDS.al, lang, 3)),
});

export const levelKeywords = (lang: Lang, level?: "al" | "ol" | "grade", years: number[] = []) =>
  metaKeywords(
    level ? examYearKeywords({ level, lang, years }).slice(0, 4) : [],
    level ? pick(LEVEL_KEYWORDS[level], lang, 5) : [],
    pick(GLOBAL_KEYWORDS, lang, 5),
  );

export const storeKeywords = (lang: Lang) => metaKeywords(COMMERCIAL_KEYWORDS.slice(0, 8), pick(SPECIAL_KEYWORDS.elaborations, lang, 3));

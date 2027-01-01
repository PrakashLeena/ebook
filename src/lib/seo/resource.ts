/**
 * Resource-page SEO text (docs/09 §B3, §B5). Pure: catalog names + resource facts in, strings out.
 * Unit-tested in tests/seo-resource.test.ts.
 */
import type { CatalogCategory, CatalogSource, CatalogSubject } from "@/lib/db/queries/catalog";
import type { RelatedResources, ResourceDetail } from "@/lib/db/queries/resourcePage";
import { formatBytes, formatPrice } from "@/lib/format";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL, PART, TERM } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { pageCount, t, tf } from "@/shared/i18n/ui";

export type ResourceNames = {
  subject: CatalogSubject;
  category: CatalogCategory;
  source?: CatalogSource;
};

/** Page titles: ≤ ~65 characters (docs/09 §B5). */
export const MAX_TITLE = 65;
export const MAX_DESCRIPTION = 155;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** The H1: an admin override wins, else the dictionary-generated title. */
export const displayTitle = (r: ResourceDetail, lang: Lang) => r.customTitle?.[lang]?.trim() || r.title[lang];

/** Non-DoE source name (DoE is implied for national past papers). */
const sourceName = (n: ResourceNames, lang: Lang) => (n.source && n.source.type !== "doe" ? n.source.names[lang] : undefined);

/**
 * Search-intent name: "2023 A/L Physics Marking Scheme", "2024 A/L Physics Past Paper Part I",
 * "Grade 7 Maths 2nd Term – Western Province 2024". Custom titles (books) are used as-is.
 */
export function intentName(r: ResourceDetail, n: ResourceNames, lang: Lang): string {
  if (r.customTitle?.[lang]?.trim()) return r.customTitle[lang]!.trim();
  const subject = n.subject.names[lang];
  const source = sourceName(n, lang);
  const term = r.term ? TERM[r.term][lang] : undefined;
  if (r.level === "grade") {
    const grade = r.grade != null ? GRADE_LABEL(r.grade)[lang] : LEVEL_SHORT.grade[lang];
    const kind = n.category.slug === "term-papers" ? term : [n.category.singular[lang], term].filter(Boolean).join(" ");
    return clean([[grade, subject, kind].filter(Boolean).join(" "), [source, r.year].filter(Boolean).join(" ")].filter(Boolean).join(" – "));
  }
  const isAnswer = r.part === "marking-scheme" || r.part === "answers";
  const what = isAnswer ? PART[r.part][lang] : n.category.singular[lang];
  const part = r.part.startsWith("part-") ? PART[r.part][lang] : undefined;
  const head = clean([r.year, LEVEL_SHORT[r.level][lang], subject, what, part, term].filter(Boolean).join(" "));
  return source ? `${head} – ${source}` : head;
}

/**
 * `<title>`: "2023 A/L Physics Marking Scheme PDF – Tamil Medium". The medium is dropped, then
 * the name is cut, until it fits. `withSiteName` = whether the layout's " · SL Book" still fits.
 */
export function resourceTitle(r: ResourceDetail, n: ResourceNames, lang: Lang, siteName: string) {
  const name = intentName(r, n, lang);
  const medium = MEDIUM_LABEL[r.medium][lang];
  const format = r.format === "html-notes" ? t(lang, "elabInteractive")
    : r.format === "html-video" || r.format === "mp4" ? t(lang, "elabVideo") : "PDF";
  const candidates = [`${name} ${format} – ${medium}`, `${name} ${format}`, name];
  const title =
    candidates.find((c) => c.length <= MAX_TITLE) ?? `${name.slice(0, MAX_TITLE - 1).replace(/\s+\S*$/, "")}…`;
  return { title, withSiteName: title.length + siteName.length + 3 <= MAX_TITLE };
}

/** "6 pages · 1.2 MB" */
export function fileFacts(r: Pick<ResourceDetail, "pages" | "sizeBytes">, lang: Lang): string {
  return [r.pages ? pageCount(lang, r.pages) : undefined, formatBytes(r.sizeBytes)].filter(Boolean).join(" · ");
}

/** Part names of the sibling files: "Part I, Part II, Marking Scheme". */
export const siblingParts = (rel: Pick<RelatedResources, "siblings">, lang: Lang) =>
  [...new Set(rel.siblings.map((s) => PART[s.part][lang]))].join(", ");

const fit = (s: string, max = MAX_DESCRIPTION) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);

/** Meta description, ≤ 155 chars and unique per resource (real facts, sibling parts). */
export function resourceDescription(
  r: ResourceDetail,
  n: ResourceNames,
  rel: RelatedResources,
  lang: Lang,
  extras: { practice?: boolean; elaboration?: boolean } = {},
): string {
  const title = `${intentName(r, n, lang)} (${MEDIUM_LABEL[r.medium][lang]})`;
  if (n.category.slug === "elaborations" || (r.format && r.format !== "pdf")) {
    const kind = r.format === "html-notes" ? "elabInteractive" : r.format === "pdf" ? "elabPdfNotes" : "elabAnimated";
    return fit([title, t(lang, kind), r.description?.[lang]].filter(Boolean).join(" · "));
  }
  const facts = fileFacts(r, lang);
  if (r.isPaid && r.priceCents) {
    return fit(tf(lang, "seoDescResourcePaid", { title, price: formatPrice(r.priceCents, lang), facts }));
  }
  const parts = siblingParts(rel, lang);
  const also = parts ? tf(lang, "seoAlsoAvailable", { parts }) : "";
  // docs/18 S6: say so when the paper has MCQ practice / an elaboration (dropped first if too long).
  const more = (extras.practice ? t(lang, "seoPracticeToo") : "") + (extras.elaboration ? t(lang, "seoElabToo") : "");
  for (const variant of [also + more, more, also, ""]) {
    const text = tf(lang, "seoDescResourceFree", { title, facts, also: variant });
    if (text.length <= MAX_DESCRIPTION) return text;
  }
  return fit(tf(lang, "seoDescResourceFree", { title, facts, also: "" }));
}

/** "About this paper": 2–4 short sentences of real facts (docs/09 §B3, §B9). */
export function aboutSentences(r: ResourceDetail, n: ResourceNames, rel: RelatedResources, lang: Lang): string[] {
  const out = [tf(lang, "aboutIntro", { title: displayTitle(r, lang), medium: MEDIUM_LABEL[r.medium][lang] })];
  out.push(tf(lang, "aboutFile", { facts: fileFacts(r, lang) }));
  const parts = siblingParts(rel, lang);
  if (parts) out.push(tf(lang, "aboutParts", { parts }));
  if (r.syllabus) out.push(t(lang, r.syllabus === "new" ? "aboutSyllabusNew" : "aboutSyllabusOld"));
  const source = n.source ? n.source.names[lang] : undefined;
  if (source) out.push(tf(lang, "aboutSource", { source }));
  out.push(t(lang, r.isPaid ? "aboutPaid" : "aboutFree"));
  return out;
}

/** BCP-47 tags used for hreflang. */
export const HREFLANG = { ta: "ta-LK", en: "en-LK", si: "si-LK" } as const;
export const OG_LOCALE = { ta: "ta_LK", en: "en_LK", si: "si_LK" } as const;

/**
 * hreflang for a resource: only the equivalents that really exist (+ itself), and x-default →
 * the English version if there is one, else itself (docs/09 §B5).
 */
export function resourceHreflang(selfPath: string, self: Lang, others: { medium: Lang; path: string }[]) {
  const languages: Record<string, string> = { [HREFLANG[self]]: selfPath };
  for (const o of others) languages[HREFLANG[o.medium]] = o.path;
  languages["x-default"] = self === "en" ? selfPath : (others.find((o) => o.medium === "en")?.path ?? selfPath);
  return languages;
}

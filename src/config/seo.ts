// ─────────────────────────────────────────────────────────────
// SEO KEYWORDS — edit freely. [INSERT_SEO_KEYWORDS_HERE]
// Converted from the master keyword file (sri_lanka_e_book_master_seo_keywords_trilingual_tanglish_singlish.txt)
// by `npm run seo:keywords` → ./seoKeywords.generated.ts; the maps below say which page uses which list.
// Keep each list ≤ ~15 per page in <meta keywords> (Google ignores the tag, Bing uses it lightly —
// the real value is in titles/descriptions/H1/body). Tanglish/Singlish go into meta keywords and the
// one-line "Also searched as" on subject pages. Never keyword-stuff hidden text.
// ─────────────────────────────────────────────────────────────
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import type { L3, Lang, Level, Stream, Term } from "@/shared/i18n/locales";

import { type KeywordBlock, KEYWORD_BLOCKS, type KeywordTag } from "./seoKeywords.generated";

export type KeywordSet = Record<Lang | "tanglish" | "singlish", string[]>;

const EMPTY = (): KeywordSet => ({ en: [], ta: [], si: [], tanglish: [], singlish: [] });

/** Fold blocks into a KeywordSet ("mixed" romanised/combined lists count as English searches). */
function setOf(blocks: KeywordBlock[]): KeywordSet {
  const out = EMPTY();
  const key: Record<KeywordTag, keyof KeywordSet> = { en: "en", ta: "ta", si: "si", tanglish: "tanglish", singlish: "singlish", mixed: "en" };
  for (const b of blocks) out[key[b.tag]].push(...b.keywords);
  return out;
}

const bySection = (section: string, heading?: (h: string) => boolean) =>
  KEYWORD_BLOCKS.filter((b) => b.section === section && (!heading || heading(b.heading)));
const headingStarts = (prefix: string) => (h: string) => h.startsWith(prefix);

/** Section 1 — every page. */
export const GLOBAL_KEYWORDS: KeywordSet = setOf(bySection("1"));

/** Sections 2, 9.1, 10.1 — level landing pages. */
export const LEVEL_KEYWORDS: Record<Level, KeywordSet> = {
  al: setOf(bySection("2")),
  ol: setOf(bySection("9", headingStarts("9.1"))),
  grade: setOf(bySection("10", (h) => /^Grade \d+$/.test(h))),
};

/** Section 2 stream lines + sections 6 (Arts) and 7 (Common) as whole-stream lists. */
export const STREAM_KEYWORDS: Record<Stream, KeywordSet> = {
  "bio-maths": filterSet(LEVEL_KEYWORDS.al, /bio|maths|science|vinjanam|vidyawa|உயிர்|ජීව|ගණිත|கணித/i),
  tech: filterSet(LEVEL_KEYWORDS.al, /tech|தொழில்நுட்ப|තාක්ෂණ/i),
  commerce: filterSet(LEVEL_KEYWORDS.al, /commerce|வர்த்தக|වාණිජ/i),
  arts: setOf(bySection("6")),
  common: setOf(bySection("7")),
};

function filterSet(set: KeywordSet, re: RegExp): KeywordSet {
  const out = EMPTY();
  for (const k of Object.keys(set) as (keyof KeywordSet)[]) out[k] = set[k].filter((w) => re.test(w));
  return out;
}

/** Keyword-file subsection → subject pages (`${level}:${subjectSlug}`). Sections 3–5, 9.2. */
const SUBJECT_HEADINGS: Record<string, string[]> = {
  "3.1": ["al:combined-maths"],
  "3.2": ["al:physics"],
  "3.3": ["al:chemistry"],
  "3.4": ["al:biology"],
  "3.5": ["al:ict"],
  "3.6": ["al:agriculture"],
  "4.1": ["al:engineering-technology"],
  "4.2": ["al:bio-systems-technology"],
  "4.3": ["al:science-for-technology"],
  "5.1": ["al:accounting"],
  "5.2": ["al:business-studies"],
  "5.3": ["al:economics"],
  Mathematics: ["ol:maths"],
  Science: ["ol:science"],
  English: ["ol:english"],
  History: ["ol:history"],
  "First Language (Tamil & Sinhala)": ["ol:tamil-language", "ol:sinhala-language"],
  Religion: ["ol:buddhism", "ol:saivaneri", "ol:islam", "ol:catholicism", "ol:christianity"],
  ICT: ["ol:ict"],
  "Business & Accounting Studies (Commerce)": ["ol:business-accounting"],
  Geography: ["ol:geography"],
  "Civic Education": ["ol:civic-education"],
  "Health & Physical Education": ["ol:health-pe"],
  "Literature (Basket 2)": ["ol:english-literature", "ol:tamil-literature", "ol:sinhala-literature"],
  "Other Basket Subjects": [
    "ol:second-language-sinhala",
    "ol:second-language-tamil",
    "ol:entrepreneurship",
    "ol:agriculture-food-tech",
    "ol:media-studies",
    "ol:design-technology",
    "ol:art",
    "ol:eastern-music",
    "ol:carnatic-music",
    "ol:western-music",
    "ol:dancing",
    "ol:drama-theatre",
    "ol:home-economics",
  ],
};

export const SUBJECT_KEYWORDS: Record<string, KeywordSet> = (() => {
  const out: Record<string, KeywordSet> = {};
  for (const [heading, keys] of Object.entries(SUBJECT_HEADINGS)) {
    const blocks = KEYWORD_BLOCKS.filter((b) => (/^\d/.test(heading) ? b.heading.startsWith(`${heading} `) : b.heading === heading));
    for (const k of keys) out[k] = setOf(blocks);
  }
  return out;
})();

/** Section 8 — special papers, by category slug. */
export const SPECIAL_KEYWORDS: Record<string, KeywordSet> = {
  "elaboration-books": setOf(bySection("8", headingStarts("8.1"))),
  elaborations: setOf(bySection("8", headingStarts("8.1"))),
  "fwc-papers": setOf(bySection("8", headingStarts("8.2"))),
  "university-papers": setOf(bySection("8", headingStarts("8.3"))),
  "school-papers": setOf(bySection("8", headingStarts("8.4"))),
  "provincial-papers": setOf(bySection("8", headingStarts("8.5"))),
};

/** Section 11 — store pages. */
export const COMMERCIAL_KEYWORDS: string[] = setOf(bySection("11")).en;

/** Section 10.2 — "Grade 7 Maths papers", "7 wasara ganithaya paper", "tharam 7 kanitham paper". */
const GRADE_SUBJECT_LINES = bySection("10", headingStarts("10.2")).flatMap((b) => b.keywords);

/** Words used for a grade subject in the 10.2 lists (English + romanised). */
const GRADE_SUBJECT_WORDS: Record<string, RegExp> = {
  maths: /\bmaths?\b|ganithaya|kanitham/i,
  science: /science|vidyawa|vinjanam/i,
  english: /english|ingrisi|aangilam/i,
  tamil: /\btamil\b|demala/i,
  sinhala: /\bsinhala\b|singalam/i,
  history: /history|ithihasaya|varalaru/i,
  geography: /geography|bugola|puviyiyal/i,
  "civic-education": /civic|puravasi|kudiyiyal/i,
  "health-pe": /health|saukya|sukatharam/i,
  ict: /\bict\b/i,
  commerce: /commerce/i,
  pts: /\bpts\b/i,
};

// ── Programmatic matrix (keyword file §12) — generated, not hand-written ──────────────────────

const uniq = (list: string[]) => [...new Set(list.map((s) => s.trim()).filter(Boolean))];

/** Formula A: level + subject + resource + medium + year → long-tail phrases for a subject page. */
export function subjectKeywords(o: { level: Level; subject: L3; lang: Lang; categories: L3[]; years: number[] }): string[] {
  const level = LEVEL_SHORT[o.level];
  const out: string[] = [];
  for (const c of o.categories.slice(0, 3)) {
    out.push(`${level[o.lang]} ${o.subject[o.lang]} ${c[o.lang]}`);
    out.push(`${level.en} ${o.subject.en} ${c.en} ${MEDIUM_LABEL[o.lang].en}`);
    out.push(`${level.en} ${o.subject.en} ${c.en} PDF`);
  }
  const years = [...o.years].sort((a, b) => b - a).slice(0, 3);
  for (const y of years) out.push(`${level.en} ${o.subject.en} past papers ${y}`);
  return uniq(out);
}

/**
 * docs/18 S6: the latest exam year found in the data and the next one — never a hard-coded year,
 * so the keywords roll forward the day the first paper of a new year is published.
 */
export function examYearKeywords(o: { level: Level; lang: Lang; years: number[]; grade?: number }): string[] {
  if (o.years.length === 0) return [];
  const latest = Math.max(...o.years);
  const next = latest + 1;
  const name: L3 = o.grade ? { en: `Grade ${o.grade}`, si: `${o.grade} ශ්‍රේණිය`, ta: `தரம் ${o.grade}` } : LEVEL_SHORT[o.level];
  const kind = o.grade ? "term test papers" : "past papers";
  return uniq([
    `${latest} ${name.en} ${kind} PDF`,
    `${name.en} ${kind} ${latest} ${MEDIUM_LABEL[o.lang].en}`,
    ...(o.lang === "en" ? [] : [`${latest} ${name[o.lang]}`]),
    o.grade ? `Grade ${o.grade} ${next} papers` : `${name.en} ${next} exam`,
    o.grade ? `${next} ${name.en} term test` : `${name.en} ${next} model papers`,
  ]);
}

/** Formula B: grade + subject + term + source + medium. */
export function gradeKeywords(o: { grade: number; subject: L3 & { slug?: string }; lang: Lang; term?: Term; sources: L3[] }): string[] {
  const g = o.grade;
  const term = o.term ? `${["1st", "2nd", "3rd"][o.term - 1]} term` : "term test";
  const out = [
    `Grade ${g} ${o.subject.en} ${term} papers`,
    `Grade ${g} ${o.subject.en} papers ${MEDIUM_LABEL[o.lang].en}`,
    ...o.sources.slice(0, 3).map((s) => `${s.en} Grade ${g} ${o.subject.en} papers`),
  ];
  const re = o.subject.slug ? GRADE_SUBJECT_WORDS[o.subject.slug] : undefined;
  if (re) out.push(...GRADE_SUBJECT_LINES.filter((k) => new RegExp(`\\b${g}\\b`).test(k) && re.test(k)));
  return uniq(out);
}

// ── Per-page selection ────────────────────────────────────────────────────────────────────────

/** Keywords a page in `lang` should use from a set: its own script, its romanised form, English. */
export function pick(set: KeywordSet | undefined, lang: Lang, n = 6): string[] {
  if (!set) return [];
  const romanised = lang === "ta" ? set.tanglish : lang === "si" ? set.singlish : [];
  return uniq([...set[lang].slice(0, n), ...romanised.slice(0, n), ...set.en.slice(0, n)]);
}

/** The romanised searches shown in the "Also searched as" line (one line, max ~6). */
export function romanisedFor(set: KeywordSet | undefined, lang: Lang, n = 6): string[] {
  if (!set) return [];
  return uniq((lang === "ta" ? set.tanglish : lang === "si" ? set.singlish : []).slice(0, n));
}

/** Final <meta keywords>: page-specific first, then level/global, capped at 15. */
export function metaKeywords(...lists: string[][]): string[] {
  return uniq(lists.flat()).slice(0, 15);
}

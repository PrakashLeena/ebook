/**
 * Shared label / slug / fileName generator. Pure and unit-tested.
 * Admins never type Sinhala/Tamil: every title is built from dictionary terms.
 *
 * Templates (empty segments are omitted; the source is omitted when it is DoE):
 *   A/L, O/L: "{year} {level} {subject} {category} – {term} – {part} ({source})"
 *   Grade:    "{grade} {subject} [{category}] – {term} – {part} – {source} ({year})"
 * `part === "full"` → no part segment. At grade level the category is omitted when it is
 * term-papers (implied by the term).
 */
import { GRADE_LABEL, LEVEL, PART, TERM } from "./dictionary";
import { LANGS, type L3, type Lang, type Level, type Part, type Term } from "./locales";
import { FILE_PREFIX } from "@/shared/brand";

export type LabelInput = {
  level: Level;
  subject: L3 & { slug: string };
  category: { singular: L3; slug: string };
  year?: number;
  grade?: number;
  term?: Term;
  source?: L3 & { slug: string; isDoe?: boolean };
  part: Part;
  medium: Lang;
};

/** Dictionary terms the generator uses — pass DB overrides here (DictionaryTerm rows). */
export type LabelDictionary = {
  level: Record<Level, L3>;
  term: Record<Term, L3>;
  part: Record<Part, L3>;
  grade: (g: number) => L3;
};

export const DEFAULT_LABEL_DICTIONARY: LabelDictionary = { level: LEVEL, term: TERM, part: PART, grade: GRADE_LABEL };

export type Labels = { title: L3; slug: string; fileName: string };

const DASH = " – ";

/** Collapse whitespace and trim. */
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Join non-empty pieces with a separator. */
const join = (pieces: (string | undefined | false)[], sep: string) =>
  pieces
    .map((p) => (p ? clean(p) : ""))
    .filter(Boolean)
    .join(sep);

const showSource = (source: LabelInput["source"]) => source && !source.isDoe && source.slug !== "doe";

function titleFor(input: LabelInput, lang: Lang, dict: LabelDictionary): string {
  const subject = input.subject[lang];
  const category = input.category.singular[lang];
  const term = input.term ? dict.term[input.term][lang] : undefined;
  const part = input.part !== "full" ? dict.part[input.part][lang] : undefined;
  const source = showSource(input.source) ? input.source![lang] : undefined;
  const year = input.year != null ? String(input.year) : undefined;

  if (input.level === "grade") {
    const grade = input.grade != null ? dict.grade(input.grade)[lang] : undefined;
    const head = join([grade, subject, input.category.slug !== "term-papers" && category], " ");
    const body = join([head, term, part, source], DASH);
    return clean(year ? `${body} (${year})` : body);
  }

  const head = join([year, dict.level[input.level][lang], subject, category], " ");
  const body = join([head, term, part], DASH);
  return clean(source ? `${body} (${source})` : body);
}

/** "past-papers" → "past-paper", "elaboration-books" → "elaboration-book", "elaborations" → "elaboration" (slug token). */
export const categorySlugToken = (slug: string) => slug.replace(/-(paper|book)s$/, "-$1").replace(/^elaborations$/, "elaboration");

/** Lowercase kebab-case ASCII. Non-ASCII and punctuation become dashes; dashes collapse. */
export const toAsciiSlug = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const MAX_SLUG_LENGTH = 180;

/** Medium word used in slugs: "…-tamil-medium" (docs/09 §B2). */
export const MEDIUM_SLUG_WORD: Record<Lang, string> = { ta: "tamil", en: "english", si: "sinhala" };

/**
 * `{year}-{level|grade-N}-{subject}-{category}-{term-N}-{source}-{part}-{medium}-medium`
 * e.g. `2023-al-physics-past-paper-marking-scheme-tamil-medium`,
 *      `2024-grade-7-maths-term-2-western-province-sinhala-medium` (docs/09 §B2).
 * Empty segments are skipped; DoE source, the default "full" part and — at grade level — the
 * term-papers category (implied by the term) are omitted, matching the title.
 * Uniqueness ("-2") is applied by `uniqueSlug`.
 */
export function buildSlug(input: LabelInput): string {
  const levelToken = input.level === "grade" && input.grade != null ? `grade-${input.grade}` : input.level;
  const impliedCategory = input.level === "grade" && input.category.slug === "term-papers";
  const parts = [
    input.year != null ? String(input.year) : "",
    levelToken,
    input.subject.slug,
    impliedCategory ? "" : categorySlugToken(input.category.slug),
    input.term ? `term-${input.term}` : "",
    showSource(input.source) ? input.source!.slug : "",
    input.part !== "full" ? input.part : "",
    `${MEDIUM_SLUG_WORD[input.medium]}-medium`,
  ];
  return toAsciiSlug(parts.filter(Boolean).join("-")).slice(0, MAX_SLUG_LENGTH).replace(/-+$/, "");
}

/** The generated slug without a "-2"/"-3" uniqueness suffix (to compare against a stored slug). */
export const slugBase = (slug: string) => slug.replace(/-medium-\d+$/, "-medium");

/** ASCII-only download name (Sinhala/Tamil filenames break some Android download managers). */
/** Rows created before the SL Book rebrand store `e-book_<slug>.pdf`; serve them with the new prefix. */
export const brandFileName = (name: string) => name.replace(/^e-book_/i, `${FILE_PREFIX}_`);

export const buildFileName = (slug: string, ext: "pdf" | "zip" = "pdf") => `${FILE_PREFIX}_${slug}.${ext}`;

export function buildTitle(input: LabelInput, dict: LabelDictionary = DEFAULT_LABEL_DICTIONARY): L3 {
  const out = {} as L3;
  for (const lang of LANGS) out[lang] = titleFor(input, lang, dict);
  return out;
}

export function generateLabels(input: LabelInput, dict: LabelDictionary = DEFAULT_LABEL_DICTIONARY): Labels {
  const slug = buildSlug(input);
  return { title: buildTitle(input, dict), slug, fileName: buildFileName(slug) };
}

/** Append "-2", "-3", … until `isTaken` says the slug is free. */
export async function uniqueSlug(base: string, isTaken: (slug: string) => boolean | Promise<boolean>): Promise<string> {
  if (!(await isTaken(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  throw new Error(`Could not find a free slug for ${base}`);
}

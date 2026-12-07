/**
 * Builds the per-language global search index (docs/16 N1, docs/15 P4). Pure — unit-tested; the
 * cached loader lives in ./load.ts.
 */
import { SUBJECT_KEYWORDS } from "@/config/seo";
import type { Catalog, CatalogSubject } from "@/lib/db/queries/catalog";
import { formatPrice } from "@/lib/format";
import { isElaborations } from "@/shared/categories";
import { GRADE_LABEL, LEVEL, MEDIUM_LABEL, PART, STREAM, TERM } from "@/shared/i18n/dictionary";
import type { L3, Lang, Level, Part, ResourceFormat, Stream, Term } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import type { SearchDoc, SearchIndex } from "@/shared/search";
import { resourceUrl, subjectUrl } from "@/shared/urls";

export type IndexResource = {
  id: string;
  slug: string;
  status: string;
  medium: Lang;
  isPaid: boolean;
  subjectId: string;
  categoryId: string;
  level: Level;
  grade?: number;
  year?: number;
  term?: number;
  part: string;
  title: L3;
  customTitle?: Partial<L3>;
  format?: ResourceFormat;
  priceCents?: number;
};

const ENGLISH_MEDIUM: Record<Lang, string> = { ta: "tamil", si: "sinhala", en: "english" };

/** Unique words of `parts`, joined (keeps the index small). */
function words(...parts: (string | undefined | null | false)[]): string {
  const seen = new Set<string>();
  for (const p of parts) for (const w of String(p || "").toLowerCase().split(/[\s/·,()–-]+/)) if (w) seen.add(w);
  return [...seen].join(" ");
}

const both = (v: L3 | undefined, lang: Lang) => (v ? [v[lang], v.en] : []);

/** Subject names in all three languages + short names + romanised (Tanglish / Singlish) forms. */
function subjectKeywords(s: CatalogSubject): string {
  const seo = SUBJECT_KEYWORDS[`${s.level}:${s.slug}`];
  const romanised = seo ? [...seo.tanglish.slice(0, 8), ...seo.singlish.slice(0, 8), ...seo.en.slice(0, 4)] : [];
  return words(s.names.ta, s.names.en, s.names.si, s.shortNames?.ta, s.shortNames?.en, s.shortNames?.si, s.slug.replace(/-/g, " "), ...romanised);
}

export function buildSearchIndex(catalog: Catalog, resources: IndexResource[], lang: Lang): SearchIndex {
  const subjects = new Map(catalog.subjects.map((s) => [s.id, s]));
  const categories = new Map(catalog.categories.map((c) => [c.id, c]));
  const k: Record<string, string> = {};
  const d: SearchDoc[] = [];
  const medium = words(MEDIUM_LABEL[lang][lang], MEDIUM_LABEL[lang].en, ENGLISH_MEDIUM[lang]);

  for (const r of resources) {
    if (r.status !== "published" || r.medium !== lang) continue;
    const subject = subjects.get(r.subjectId);
    const category = categories.get(r.categoryId);
    if (!subject || !category) continue;
    k[subject.id] ??= subjectKeywords(subject);
    const elab = isElaborations(category.slug);
    const title = r.customTitle?.[lang]?.trim() || r.title[lang] || r.title.en;
    const english = r.customTitle?.en?.trim() || r.title.en;
    const video = r.format === "html-video" || r.format === "mp4";
    d.push({
      i: r.id,
      u: resourceUrl({ slug: r.slug, medium: lang, isPaid: r.isPaid, elaboration: elab }),
      g: elab ? "e" : r.isPaid ? "b" : "p",
      t: title,
      ...(english && english !== title ? { e: english } : {}),
      s: subject.id,
      w: words(
        ...both(LEVEL[r.level], lang),
        r.level === "al" ? "a/l al" : r.level === "ol" ? "o/l ol" : "",
        ...subject.streams.flatMap((st) => both(STREAM[st as Stream], lang)),
        r.grade != null && `grade ${r.grade} ${GRADE_LABEL(r.grade)[lang]}`,
        r.term != null && TERM[r.term as Term] && `${TERM[r.term as Term].en} ${TERM[r.term as Term][lang]}`,
        PART[r.part as Part] && `${PART[r.part as Part].en} ${PART[r.part as Part][lang]}`,
        ...both(category.names, lang),
        elab && (video ? `video ${t(lang, "elabVideo")}` : `notes ${t(lang, "elabNotes")}`),
        medium,
      ),
      ...(r.year != null ? { y: r.year } : {}),
      c: r.isPaid ? (r.priceCents ? formatPrice(r.priceCents, lang) : "") : "free",
      ...(elab ? { v: video ? ("v" as const) : ("n" as const) } : {}),
    });
  }

  for (const s of catalog.subjects) {
    if (!s.mediums.includes(lang)) continue;
    k[s.id] ??= subjectKeywords(s);
    const level = words(...both(LEVEL[s.level], lang), s.level === "al" ? "a/l al" : s.level === "ol" ? "o/l ol" : "", medium);
    if (s.level === "grade") {
      for (const g of s.grades) {
        d.push({ i: `s:${s.id}:${g}`, u: subjectUrl(lang, s, { grade: g }), g: "s", t: `${s.names[lang]} · ${GRADE_LABEL(g)[lang]}`, s: s.id, w: words(level, `grade ${g}`, GRADE_LABEL(g)[lang]) });
      }
    } else {
      d.push({ i: `s:${s.id}`, u: subjectUrl(lang, s), g: "s", t: s.names[lang], ...(s.names.en !== s.names[lang] ? { e: s.names.en } : {}), s: s.id, w: words(level, ...s.streams.flatMap((st) => both(STREAM[st as Stream], lang))) });
    }
  }
  // Newest first inside each group (ties in score keep this order).
  d.sort((a, b) => (b.y ?? 0) - (a.y ?? 0));
  return { v: 1, lang, k, d };
}

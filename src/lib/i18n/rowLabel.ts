import "server-only";

import type { CatalogCategory, CatalogSource } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { formatBytes, formatPrice } from "@/lib/format";
import { resourceUrl } from "@/shared/urls";
import type { PaperKind } from "@/components/resources/PaperCover";

import { MEDIUM_LABEL, PART, TERM } from "./dictionary";
import type { Lang, Term } from "./locales";
import { pageCount } from "./ui";

/** Plain, client-safe row model (no dictionaries needed on the client). */
export type RowView = {
  id: string;
  /** The resource's own page (resourceUrl). */
  href: string;
  label: string;
  /** "PDF · 1.2 MB · 6 pages" */
  meta: string;
  /** Same without the size — free rows show the size on the download button instead. */
  metaNoSize: string;
  /** "1.2 MB" */
  size: string;
  /** "PDF" | "ZIP". */
  fileKind: string;
  /** Free files: direct CDN link when the file is stored as an attachment (docs/19 T5), else /api/download/:id. */
  downloadHref: string;
  isPaid: boolean;
  price?: string;
  year?: number;
  /** Paper part (full, part-1…, marking-scheme, answers) — orders the rows inside a year card (docs/20 U2). */
  part?: string;
  term?: Term;
  sourceSlug?: string;
  categorySlug: string;
  coverKey?: string;
  pages?: number;
  cover: { subject: string; year?: number; type: string; medium: string; variant: "paper" | "answer"; kind: PaperKind };
  /** Teaser of the elaboration that explains this paper (docs/14 R5.2 "Elaboration →" chip). */
  elaborationHref?: string;
  /** docs/18 S6: published in the last 60 days → "New" badge. */
  isNew?: boolean;
};

/** "New" window for papers (docs/18 S6). */
export const NEW_FOR_MS = 60 * 86_400_000;
export const isNewPaper = (publishedAt: string | undefined, now = Date.now()) =>
  publishedAt != null && now - Date.parse(publishedAt) < NEW_FOR_MS;

type Ctx = {
  lang: Lang;
  sources: Map<string, CatalogSource>;
  categories: Map<string, CatalogCategory>;
  subjectName?: string;
};

const DASH = " – ";
const join = (pieces: (string | undefined | false)[]) => pieces.filter(Boolean).join(DASH);

/**
 * "paper" rows sit under a year header on a category tab: "Part I", "Royal College – Full Paper".
 * "grade" rows are filtered by term/source: "Western Province – 2024", "Model Paper – 2023".
 */
export function toRowView(r: ResourceItem, ctx: Ctx, style: "paper" | "grade"): RowView {
  const { lang } = ctx;
  const source = r.sourceId ? ctx.sources.get(r.sourceId) : undefined;
  const category = ctx.categories.get(r.categoryId);
  const sourceName = source && source.type !== "doe" ? source.names[lang] : undefined;
  const partName = PART[r.part][lang];
  const custom = r.customTitle?.[lang]?.trim();
  const coverType = r.part === "full" ? (category?.singular[lang] ?? partName) : partName;

  let label: string;
  if (custom) {
    label = custom;
  } else if (style === "paper") {
    label = join([sourceName, r.term ? TERM[r.term][lang] : undefined, partName]);
  } else {
    const head =
      sourceName ?? (category && category.slug !== "term-papers" ? category.singular[lang] : undefined) ?? undefined;
    label = join([head, r.part !== "full" && partName, r.year != null && String(r.year)]) || partName;
  }

  const kind = r.mime === "application/zip" ? "ZIP" : "PDF";
  const size = formatBytes(r.sizeBytes);
  const pages = r.pages ? pageCount(lang, r.pages) : undefined;
  const meta = [kind, size, pages].filter(Boolean);
  const answer =
    r.part === "marking-scheme" ||
    r.part === "answers" ||
    category?.slug.includes("marking-scheme") === true ||
    category?.slug.includes("answers") === true;

  return {
    id: r.id,
    href: resourceUrl({ slug: r.slug, medium: lang, isPaid: r.isPaid, elaboration: category?.slug === "elaborations" }),
    label,
    meta: meta.join(" · "),
    metaNoSize: [kind, pages].filter(Boolean).join(" · "),
    size,
    fileKind: kind,
    downloadHref: r.directUrl ?? `/api/download/${r.id}`,
    isPaid: r.isPaid,
    price: r.isPaid && r.priceCents ? formatPrice(r.priceCents, lang) : undefined,
    year: r.year,
    part: r.part,
    term: r.term,
    sourceSlug: source?.slug,
    categorySlug: category?.slug ?? "",
    coverKey: r.coverKey,
    pages: r.pages,
    isNew: isNewPaper(r.publishedAt),
    cover: {
      subject: ctx.subjectName ?? r.title[lang],
      year: r.year,
      type: coverType,
      medium: MEDIUM_LABEL[lang][lang].toUpperCase(),
      variant: answer ? "answer" : "paper",
      kind: answer ? "ms" : r.part === "part-1" ? "p1" : r.part === "part-2" ? "p2" : r.part === "part-3" ? "p3" : "past",
    },
  };
}

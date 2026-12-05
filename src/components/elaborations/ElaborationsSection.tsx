import "server-only";

import { NotebookPen, PlayCircle } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/resources/EmptyState";
import { SectionTabs } from "@/components/resources/SectionTabs";
import type { Catalog } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { formatPrice } from "@/lib/format";
import type { ElabAccess } from "@/lib/elaborations/access";
import { type ElabType, elabTypeOf } from "@/lib/elaborations/section";
import { ScrollRow } from "@/components/ui/ScrollRow";
import { MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { mcqCount, minutes, pageCount, t, tf } from "@/shared/i18n/ui";
import { elaborationViewerUrl, resourceUrl } from "@/shared/urls";

import { type ElabCardStrings, type ElabCardView, ElaborationCard } from "./ElaborationCard";

type Props = {
  lang: Lang;
  catalog: Catalog;
  title: string;
  subjectName: string;
  /** Past Papers section URL (the subject page). */
  papersHref: string;
  /** This section's URL, without query. */
  sectionHref: string;
  items: ResourceItem[];
  /** The subject's past papers (for "Recommended": elaborations of the newest papers). */
  papers: ResourceItem[];
  /** This student's access / saved / progress state. */
  access: ElabAccess;
  type: ElabType;
  year?: number;
};

export function toElabCard(r: ResourceItem, lang: Lang, subjectName: string, elabSingular: string, access: ElabAccess): ElabCardView {
  const type = elabTypeOf(r.format);
  const badge =
    type === "video"
      ? r.durationSec
        ? minutes(lang, r.durationSec)
        : undefined
      : r.questionCount
        ? mcqCount(lang, r.questionCount)
        : r.pages
          ? pageCount(lang, r.pages)
          : undefined;
  const label = r.customTitle?.[lang]?.trim() || r.title[lang];
  return {
    id: r.id,
    href: resourceUrl({ slug: r.slug, medium: lang, isPaid: r.isPaid, elaboration: true }),
    openHref: elaborationViewerUrl(lang, r.id),
    canOpen: access.open.has(r.id),
    saved: access.saved.has(r.id),
    progress: access.progress.get(r.id),
    label,
    type,
    badge,
    isPaid: r.isPaid,
    price: r.isPaid && r.priceCents ? formatPrice(r.priceCents, lang) : undefined,
    year: r.year,
    cover: { subject: subjectName, year: r.year, type: elabSingular, medium: MEDIUM_LABEL[lang][lang].toUpperCase() },
  };
}

/**
 * The Elaborations section of a subject page (docs/14 R1/R5): section tabs, Notes | Video sub-tabs,
 * year chips, then the cards — or a friendly empty state. Never hidden, never a 404.
 */
export function ElaborationsSection({ lang, catalog, title, subjectName, papersHref, sectionHref, items, papers, access, type, year }: Props) {
  const singular = catalog.categories.find((c) => c.slug === "elaborations")?.singular[lang] ?? t(lang, "sectionElaborations");
  const ofType = items.filter((r) => elabTypeOf(r.format) === type);
  const years = [...new Set(ofType.map((r) => r.year).filter((y): y is number => y != null))].sort((a, b) => b - a);
  const shown = year != null ? ofType.filter((r) => r.year === year) : ofType;
  const strings: ElabCardStrings = {
    free: t(lang, "free"),
    owned: t(lang, "owned"),
    open: t(lang, "elabOpen"),
    buy: t(lang, "buy"),
    preview: t(lang, "elabPreview"),
    locked: t(lang, "elabLocked"),
    save: t(lang, "saveItem"),
    saved: t(lang, "savedState"),
    buyToSave: t(lang, "buyToSave"),
  };
  const card = (r: ResourceItem) => toElabCard(r, lang, subjectName, singular, access);
  // "Recommended": elaborations of the newest past paper year (linked, or of that year).
  const newest = Math.max(0, ...papers.map((p) => p.year ?? 0));
  const newestIds = new Set(papers.filter((p) => p.year === newest).map((p) => p.id));
  const recommended =
    year == null && newest > 0
      ? ofType.filter((r) => r.relatedPaperIds?.some((id) => newestIds.has(id)) || r.year === newest).slice(0, 8)
      : [];
  const href = (q: { type?: ElabType; year?: number }) => {
    const p = new URLSearchParams();
    if ((q.type ?? type) === "video") p.set("type", "video");
    if (q.year != null) p.set("year", String(q.year));
    const s = p.toString();
    return s ? `${sectionHref}?${s}` : sectionHref;
  };
  const subTabs = [
    { key: "notes" as const, label: t(lang, "elabNotes"), Icon: NotebookPen },
    { key: "video" as const, label: t(lang, "elabVideo"), Icon: PlayCircle },
  ];

  return (
    <article className="elab-section">
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">{title}</h1>
      <SectionTabs lang={lang} active="elaborations" papersHref={papersHref} elaborationsHref={sectionHref} />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label={t(lang, "elabTypes")} className="flex gap-1.5">
          {subTabs.map(({ key, label, Icon }) => {
            const on = key === type;
            return (
              <Link
                key={key}
                href={href({ type: key })}
                prefetch={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-150 ${
                  on ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"
                }`}
              >
                <Icon aria-hidden size={16} />
                {label}
              </Link>
            );
          })}
        </nav>
        <p className="text-xs text-ink-2">
          {MEDIUM_LABEL[lang][lang]} · {tf(lang, "elabCount", { n: items.length })}
        </p>
      </div>
      {years.length > 1 ? (
        <nav aria-label={t(lang, "elabYears")} className="-mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {[undefined, ...years].map((y) => {
            const on = y === year;
            return (
              <Link
                key={y ?? "all"}
                href={href({ year: y })}
                prefetch={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-9 shrink-0 items-center rounded-full border px-3 text-sm font-semibold ${
                  on ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"
                }`}
              >
                {y ?? t(lang, "all")}
              </Link>
            );
          })}
        </nav>
      ) : null}
      {recommended.length > 0 && recommended.length < shown.length ? (
        <section aria-labelledby="elab-recommended" className="mb-3">
          <h2 id="elab-recommended" className="mb-1.5 text-sm font-bold">
            {t(lang, "elabRecommended")}
          </h2>
          <ScrollRow className="elab-row -mx-4 flex gap-2.5 px-4 pb-1">
            <ul className="flex gap-2.5">
              {recommended.map((r) => (
                <ElaborationCard key={r.id} view={card(r)} lang={lang} strings={strings} />
              ))}
            </ul>
          </ScrollRow>
        </section>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState message={items.length === 0 ? t(lang, "elabEmpty") : t(lang, type === "video" ? "elabVideoEmpty" : "elabNotesEmpty")} />
      ) : (
        <ul className="card-grid">
          {shown.map((r) => (
            <ElaborationCard key={r.id} view={card(r)} lang={lang} strings={strings} />
          ))}
        </ul>
      )}
    </article>
  );
}

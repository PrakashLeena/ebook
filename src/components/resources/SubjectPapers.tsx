import "server-only";

import { Suspense } from "react";

import { JsonLd } from "@/components/seo/JsonLd";
import type { SubjectPageSeo } from "@/lib/seo/subjectPage";

import { BookCard } from "@/components/store/BookCard";
import {
  type Catalog,
  type CatalogCategory,
  type CatalogSubject,
  categoryMap,
  type ResourceItem,
  sourceMap,
} from "@/lib/db/queries";
import type { Lang, Term } from "@/shared/i18n/locales";
import { type RowView, toRowView } from "@/lib/i18n/rowLabel";
import { gradeBrowserStrings, rowStrings, yearRangeStrings } from "@/lib/i18n/strings";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { isElaborations } from "@/shared/categories";
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";

import { CategoryTabs } from "./CategoryTabs";
import { EmptyState } from "./EmptyState";
import { SectionTabs } from "./SectionTabs";
import type { Chip } from "./FilterChips";
import { GradeBrowser } from "./GradeBrowser";
import { PapersViewToggle } from "./PapersViewToggle";
import { countPapers } from "@/shared/papers";
import { FlatResourceList, ResourceList } from "./ResourceList";
import { YearRangeDownload, type YearStat } from "./YearRangeDownload";

/** Categories shown as a card grid instead of year-grouped rows. */
const BOOK_CATEGORIES = new Set(["elaborations", "elaboration-books", "short-notes", "resource-books"]);

/**
 * Visible tabs: the level default (always shown, with an empty state) + any category with
 * ≥ 1 published resource for this subject in this medium.
 */
export function visibleTabs(
  candidates: CatalogCategory[],
  defaultCat: CatalogCategory | undefined,
  resources: ResourceItem[],
) {
  const used = new Set(resources.map((r) => r.categoryId));
  // Elaborations are their own section (docs/14 R1), never a chip inside Past Papers.
  return candidates.filter((c) => !isElaborations(c.slug) && (c.id === defaultCat?.id || used.has(c.id)));
}

/** Chips for grade-style lists: "All" + sources and non-term categories that actually have papers. */
export function gradeChips(rows: RowView[], catalog: Catalog, lang: Lang): Chip[] {
  const chips: Chip[] = [{ key: "", label: t(lang, "all") }];
  const sourcesWithRows = new Set(rows.map((r) => r.sourceSlug).filter(Boolean));
  for (const s of catalog.sources) {
    if (s.type !== "doe" && sourcesWithRows.has(s.slug)) {
      chips.push({ key: `source:${s.slug}`, label: (s.shortNames ?? s.names)[lang] });
    }
  }
  const catsWithRows = new Set(rows.map((r) => r.categorySlug));
  for (const c of catalog.categories) {
    if (c.slug !== "term-papers" && catsWithRows.has(c.slug)) {
      chips.push({ key: `category:${c.slug}`, label: c.names[lang] });
    }
  }
  return chips;
}

/** Term of the most recent paper (so the default tab is never needlessly empty). */
export const latestTerm = (rows: RowView[]): Term => rows.find((r) => r.term != null)?.term ?? 1;

/** Grade-style browser with a server-rendered fallback (full list) for no-JS + crawlers. */
export function GradeList({
  rows,
  catalog,
  lang,
  showTerms,
}: {
  rows: RowView[];
  catalog: Catalog;
  lang: Lang;
  showTerms: boolean;
}) {
  const strings = gradeBrowserStrings(lang);
  if (rows.length === 0) return <EmptyState message={strings.noPapersYet} />;
  return (
    <>
    <div className="mb-1 flex justify-end">
      <PapersViewToggle labels={{ grid: t(lang, "viewGrid"), list: t(lang, "viewList"), view: t(lang, "viewToggle") }} />
    </div>
    <Suspense fallback={<FlatResourceList rows={rows} lang={lang} strings={strings} />}>
      <GradeBrowser
        rows={rows}
        chips={gradeChips(rows, catalog, lang)}
        defaultTerm={latestTerm(rows)}
        showTerms={showTerms}
        lang={lang}
        strings={strings}
      />
    </Suspense>
    </>
  );
}

type SubjectPapersProps = {
  lang: Lang;
  catalog: Catalog;
  subject: CatalogSubject;
  tabs: CatalogCategory[];
  active: CatalogCategory;
  defaultCat: CatalogCategory | undefined;
  resources: ResourceItem[];
  /** Subject URL without a category, e.g. /ta/al/bio-maths/physics */
  basePath: string;
  /** The subject's Elaborations section (docs/14 R1). */
  elaborationsHref: string;
  /** paperId → elaboration teaser ("Elaboration →" chip on the card). */
  elaborationFor?: Map<string, string>;
  /** docs/18 S5: the subject's MCQ Practice section (only when it has published sets). */
  practiceHref?: string;
  /** Intro paragraph, "Also searched as" line and CollectionPage JSON-LD. */
  seo?: Pick<SubjectPageSeo, "intro" | "alsoSearchedAs" | "jsonLd">;
};

/** Body of an A/L or O/L subject page: h1, category tabs, then the active tab's content. */
export function SubjectPapers({
  lang,
  catalog,
  subject,
  tabs,
  active,
  defaultCat,
  resources,
  basePath,
  elaborationsHref,
  elaborationFor,
  practiceHref,
  seo,
}: SubjectPapersProps) {
  const withElab = (row: RowView): RowView => {
    const href = elaborationFor?.get(row.id);
    return href ? { ...row, elaborationHref: href } : row;
  };
  const ctx = { lang, sources: sourceMap(catalog), categories: categoryMap(catalog), subjectName: subject.names[lang] };
  const inTab = resources.filter((r) => r.categoryId === active.id);
  const strings = rowStrings(lang);

  let body: React.ReactNode;
  if (inTab.length === 0) {
    body = <EmptyState message={t(lang, "noPapersYet")} />;
  } else if (BOOK_CATEGORIES.has(active.slug)) {
    body = (
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {inTab.map((r) => (
          <BookCard key={r.id} row={toRowView(r, ctx, "paper")} lang={lang} strings={strings} />
        ))}
      </ul>
    );
  } else if (active.slug === "term-papers") {
    // O/L Grade 11 term papers use the grade-style term tabs + filters (docs/03-ui-design.md §4.3).
    body = <GradeList rows={inTab.map((r) => withElab(toRowView(r, ctx, "grade")))} catalog={catalog} lang={lang} showTerms />;
  } else {
    const rows = inTab.map((r) => withElab(toRowView(r, ctx, "paper")));
    const toggle = <PapersViewToggle labels={{ grid: t(lang, "viewGrid"), list: t(lang, "viewList"), view: t(lang, "viewToggle") }} />;
    body = (
      <>
        {active.supportsYearRange ? (
          <YearRangeDownload
            stats={freeYearStats(inTab)}
            subjectId={subject.id}
            categoryId={active.id}
            medium={lang}
            siteKey={turnstileSiteKey()}
            strings={yearRangeStrings(lang)}
            trailing={toggle}
          />
        ) : (
          <div className="my-2 flex justify-end">{toggle}</div>
        )}
        <ResourceList rows={rows} lang={lang} strings={strings} />
      </>
    );
  }

  return (
    <article>
      {/* docs/18 S4: big title, medium + level chips and the paper count on one small line. */}
      <header className="mb-2">
        <h1 className="text-[28px] leading-tight font-extrabold sm:text-[40px]">{subject.names[lang]}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-free-tint px-2 py-0.5 text-free">{MEDIUM_LABEL[lang][lang]}</span>
          <span className="rounded-full bg-ink/8 px-2 py-0.5 text-ink">{LEVEL_SHORT[subject.level][lang]}</span>
          <span className="text-ink-2">{t(lang, "papersCount").replace("{n}", String(countPapers(resources)))}</span>
        </p>
      </header>
      <SectionTabs lang={lang} active="papers" papersHref={basePath} elaborationsHref={elaborationsHref} practiceHref={practiceHref} />
      {tabs.length > 1 ? (
        <CategoryTabs
          label={subject.names[lang]}
          activeSlug={active.slug}
          tabs={tabs.map((c) => ({
            slug: c.slug,
            label: c.names[lang],
            href: c.id === defaultCat?.id ? basePath : `${basePath}/${c.slug}`,
          }))}
        />
      ) : null}
      {body}
      {/* The SEO intro is real, visible text — below the papers so they stay above the fold. */}
      {seo?.intro ? <p className="mt-6 text-sm leading-relaxed text-ink-2">{seo.intro}</p> : null}
      {seo ? <AlsoSearchedAs lang={lang} terms={seo.alsoSearchedAs} /> : null}
      {seo ? <JsonLd data={seo.jsonLd} /> : null}
    </article>
  );
}

/** Free files per year (for the range picker's "~N files · X MB" summary). */
function freeYearStats(items: ResourceItem[]): YearStat[] {
  const byYear = new Map<number, YearStat>();
  for (const r of items) {
    if (r.isPaid || r.year == null) continue;
    const s = byYear.get(r.year) ?? { year: r.year, files: 0, bytes: 0 };
    s.files += 1;
    s.bytes += r.sizeBytes;
    byYear.set(r.year, s);
  }
  return [...byYear.values()];
}

/** One small, visible line of romanised searches (docs/08-seo.md §1) — never hidden text. */
export function AlsoSearchedAs({ lang, terms }: { lang: Lang; terms: string[] }) {
  if (terms.length === 0) return null;
  return (
    <p className="mt-6 line-clamp-2 text-xs text-ink-2">
      {t(lang, "alsoSearchedAs")}: {terms.join(" · ")}
    </p>
  );
}

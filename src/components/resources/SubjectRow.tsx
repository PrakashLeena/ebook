import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { DEFAULT_SUBJECT_ICON, SUBJECT_ICON } from "@/components/ui/icons";
import type { Lang } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

/** "5 papers · 2017–2023", "3 papers · 2022" (single year), or muted "Coming soon" (docs/11 §3.2). */
export function subjectMeta(lang: Lang, papers: number, first?: number, last?: number): { text: string; empty: boolean } {
  if (papers <= 0) return { text: t(lang, "comingSoon"), empty: true };
  if (first == null || last == null) return { text: tf(lang, "papersCount", { n: papers }), empty: false };
  return { text: tf(lang, "papersCountYears", { n: papers, years: first === last ? String(first) : `${first}–${last}` }), empty: false };
}

/** Subjects with papers first (original order kept within each group). */
export function withPapersFirst<T>(items: T[], papers: (item: T) => number): T[] {
  return [...items.filter((i) => papers(i) > 0), ...items.filter((i) => papers(i) <= 0)];
}

/**
 * Subject card (docs/19 T2: ≥ 72px, 17px semibold name, 28px icon, hover lift): `[icon 48] [name (wraps, ≤ 3 lines) + meta] [chevron]` — the icon and chevron are
 * separate flex items, never on top of the text. Optional latest-year links below (past-paper hubs).
 */
export function SubjectRow({
  href,
  slug,
  name,
  lang,
  papers,
  first,
  last,
  paperLinks = [],
  paperLinksLabel,
}: {
  href: string;
  slug: string;
  name: string;
  lang: Lang;
  papers: number;
  first?: number;
  last?: number;
  paperLinks?: { year: number; href: string }[];
  paperLinksLabel?: string;
}) {
  const Icon = SUBJECT_ICON[slug] ?? DEFAULT_SUBJECT_ICON;
  const meta = subjectMeta(lang, papers, first, last);
  return (
    <li className={`card subject-card flex min-h-[72px] min-w-0 flex-col gap-2 rounded-xl px-3 py-2.5${meta.empty ? " subject-card--empty" : ""}`}>
      <Link href={href} rel={meta.empty ? "nofollow" : undefined} prefetch={meta.empty ? false : null} className="group flex min-w-0 flex-1 items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-al-tint text-ink">
          <Icon size={28} strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span title={name} className="line-clamp-3 text-[17px] leading-snug font-semibold wrap-anywhere">
            {name}
          </span>
          <span className={`text-[13px] leading-snug ${meta.empty ? "text-ink-2/80 italic" : "text-ink-2"}`}>{meta.text}</span>
        </span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-2" />
      </Link>
      {paperLinks.length > 0 ? (
        <nav aria-label={paperLinksLabel} className="flex min-w-0 flex-wrap gap-1.5 pl-[60px]">
          {paperLinks.map(({ year, href: paperHref }) => (
            <Link
              key={year}
              href={paperHref}
              className="rounded-full border border-line bg-paper px-2 py-1 text-xs font-semibold text-ink hover:border-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {year}
            </Link>
          ))}
        </nav>
      ) : null}
    </li>
  );
}

/** 1 column (row cards) < 640 · 2 at sm · 3 at lg · 4 at xl. Tracks are minmax(0, 1fr). */
export function SubjectList({ children }: { children: React.ReactNode }) {
  return <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4">{children}</ul>;
}

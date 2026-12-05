"use client";

import { ArrowRight, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type CSSProperties, useEffect, useState } from "react";

import { BookCover } from "@/components/resources/PaperCover";
import { BuyOrOpen } from "@/components/store/BuyOrOpen";
import { ScrollRow } from "@/components/ui/ScrollRow";
import type { Lang } from "@/shared/i18n/locales";
import { resourceUrl } from "@/shared/urls";

export type StoreCard = {
  id: string;
  slug: string;
  level: string;
  subjectId: string;
  subjectName: string;
  title: string;
  price: string;
  priceCents: number;
  /** "Physics · English Medium · 148 pages" */
  meta: string;
  mediumLabel: string;
  cover?: string;
};

export type StoreStrings = {
  all: string;
  level: string;
  subject: string;
  search: string;
  sort: string;
  sortNewest: string;
  sortPriceLow: string;
  clearFilters: string;
  noMatch: string;
  empty: string;
  browseFree: string;
  buy: string;
  openInLibrary: string;
  ribbon: string;
};

type Sort = "new" | "price";
type Filters = { level: string; subject: string; q: string; sort: Sort };

type GridProps = {
  lang: Lang;
  items: StoreCard[];
  levels: { key: string; label: string }[];
  /** Free past papers for the empty state. */
  freeHref: string;
  strings: StoreStrings;
};

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Store grid (docs/11 §4.1): level chips + subject select + title search (debounced, client-side —
 * the store has ≤ 200 items) + sort. State lives in the URL (?level=al&subject=…&q=…&sort=price).
 */
export function StoreGrid(props: GridProps) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlQ = params.get("q") ?? "";
  const [query, setQuery] = useState(urlQ);

  const filters: Filters = {
    level: params.get("level") ?? "",
    subject: params.get("subject") ?? "",
    q: urlQ,
    sort: params.get("sort") === "price" ? "price" : "new",
  };

  const replace = (next: Partial<Record<keyof Filters, string>>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v && !(k === "sort" && v === "new")) sp.set(k, v);
      else sp.delete(k);
    }
    if ("level" in next) sp.delete("subject");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Debounce typing into the URL (the list filters on the URL value).
  useEffect(() => {
    if (query.trim() === urlQ) return;
    const timer = window.setTimeout(() => replace({ q: query.trim() }), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `replace` reads the latest params; re-run only on typing.
  }, [query]);

  return (
    <StoreGridView
      {...props}
      filters={filters}
      query={query}
      onQuery={setQuery}
      onSet={(k, v) => replace({ [k]: v })}
      onClear={() => {
        setQuery("");
        router.replace(pathname, { scroll: false });
      }}
    />
  );
}

/** Hook-free render — also the prerendered Suspense fallback (no filters applied). */
export function StoreGridView({
  lang,
  items,
  levels,
  freeHref,
  strings,
  filters = { level: "", subject: "", q: "", sort: "new" },
  query = "",
  onQuery,
  onSet,
  onClear,
}: GridProps & {
  filters?: Filters;
  query?: string;
  onQuery?: (q: string) => void;
  onSet?: (key: keyof Filters, value: string) => void;
  onClear?: () => void;
}) {
  const byLevel = items.filter((i) => !filters.level || i.level === filters.level);
  const subjects = [...new Map(byLevel.map((i) => [i.subjectId, i.subjectName])).entries()];
  const needle = filters.q.toLocaleLowerCase();
  const shown = byLevel
    .filter((i) => !filters.subject || i.subjectId === filters.subject)
    .filter((i) => !needle || i.title.toLocaleLowerCase().includes(needle) || i.subjectName.toLocaleLowerCase().includes(needle));
  if (filters.sort === "price") shown.sort((a, b) => a.priceCents - b.priceCents);
  const filtered = Boolean(filters.level || filters.subject || filters.q || filters.sort !== "new");

  const chip = (key: string, label: string) => {
    const on = filters.level === key;
    return (
      <button
        key={key || "all"}
        type="button"
        aria-pressed={on}
        onClick={() => onSet?.("level", key)}
        className={`min-h-10 shrink-0 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
          on ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"
        }`}
      >
        {label}
      </button>
    );
  };
  const control = "min-h-10 min-w-0 rounded-[10px] border border-line bg-card px-2.5 text-sm font-semibold text-ink";

  return (
    <div>
      {/* Sticky under the header on phones; static from lg. */}
      <div className="sticky top-14 z-10 -mx-4 mb-3 flex flex-col gap-2 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur-md lg:static lg:mx-0 lg:rounded-xl lg:border lg:bg-card lg:px-3">
        <ScrollRow role="group" aria-label={strings.level} activeKey={filters.level} className="-mx-1 flex gap-2 px-1">
          {chip("", strings.all)}
          {levels.map((l) => chip(l.key, l.label))}
        </ScrollRow>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <label className="relative col-span-2 flex min-w-0 items-center sm:w-64">
            <span className="sr-only">{strings.search}</span>
            <Search aria-hidden size={16} className="pointer-events-none absolute left-2.5 text-ink-2" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery?.(e.target.value)}
              placeholder={strings.search}
              maxLength={80}
              className={`${control} w-full pl-8 font-normal`}
            />
          </label>
          {subjects.length > 1 ? (
            <label className="flex min-w-0">
              <span className="sr-only">{strings.subject}</span>
              <select value={filters.subject} onChange={(e) => onSet?.("subject", e.target.value)} className={`${control} w-full sm:w-auto sm:max-w-56`}>
                <option value="">{strings.subject}</option>
                {subjects.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex min-w-0">
            <span className="sr-only">{strings.sort}</span>
            <select value={filters.sort} onChange={(e) => onSet?.("sort", e.target.value)} className={`${control} w-full sm:w-auto`}>
              <option value="new">{strings.sortNewest}</option>
              <option value="price">{strings.sortPriceLow}</option>
            </select>
          </label>
          {filtered ? (
            <button type="button" onClick={onClear} className="col-span-2 min-h-10 justify-self-start text-sm font-semibold text-ink underline sm:col-span-1">
              {strings.clearFilters}
            </button>
          ) : null}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card px-4 py-8 text-center text-ink-2">
          <p className="text-[15px]">{items.length === 0 ? strings.empty : strings.noMatch}</p>
          <Link href={freeHref} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline">
            {strings.browseFree}
            <ArrowRight aria-hidden size={16} />
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4 min-[1440px]:grid-cols-5">
          {shown.map((i, n) => (
            <BookCard key={i.id} item={i} lang={lang} strings={strings} index={n} />
          ))}
        </ul>
      )}
    </div>
  );
}

function BookCard({ item: i, lang, strings, index }: { item: StoreCard; lang: Lang; strings: StoreStrings; index: number }) {
  const href = resourceUrl({ slug: i.slug, medium: lang, isPaid: true });
  return (
    <li
      style={{ "--i": Math.min(index, 8) } as CSSProperties}
      className="card book-card card-lift enter flex min-w-0 flex-col overflow-hidden rounded-xl"
    >
      <Link href={href} prefetch={false} className="paper-cover-link block p-2 pb-0" tabIndex={-1} aria-hidden>
        {i.cover ? (
          <span className="relative block aspect-[3/4] overflow-hidden rounded-[0.7rem] bg-al-tint">
            <Image src={i.cover} alt="" fill sizes="(min-width: 1440px) 18vw, (min-width: 1024px) 23vw, (min-width: 640px) 31vw, 46vw" className="object-cover" />
          </span>
        ) : (
          <BookCover subject={i.subjectName} title={i.title} medium={i.mediumLabel.toUpperCase()} ribbon={strings.ribbon} lang={lang} />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
        <Link href={href} prefetch={false} title={i.title} className="line-clamp-2 text-sm leading-snug font-bold wrap-anywhere hover:underline">
          {i.title}
        </Link>
        <p className="text-xs leading-snug text-ink-2 wrap-anywhere">{i.meta}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 pt-1.5">
          <span className="text-[15px] font-extrabold text-ink tabular-nums">{i.price}</span>
          <BuyOrOpen
            lang={lang}
            id={i.id}
            buyLabel={strings.buy}
            openLabel={strings.openInLibrary}
            iconSize={15}
            className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-bold"
          />
        </div>
      </div>
    </li>
  );
}

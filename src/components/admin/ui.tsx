import Link from "next/link";
import type { ReactNode } from "react";

/** Admin UI primitives (English-only, desktop-first, usable at 390 px). */

export const inputClass =
  "min-h-10 w-full rounded-lg border border-line bg-paper px-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60";
/**
 * Native file input with a visible "Choose file" button. Tailwind's preflight strips the
 * `::file-selector-button` background and border, which made the button look invisible.
 */
export const fileInputClass =
  "block w-full max-w-full cursor-pointer rounded-lg border border-dashed border-line bg-paper text-sm text-ink file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-lg file:border-0 file:bg-ink file:px-4 file:text-sm file:font-bold file:text-white hover:file:opacity-90";
export const buttonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-ink px-3.5 text-sm font-bold text-white disabled:opacity-50";
export const secondaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3.5 text-sm font-semibold text-ink disabled:opacity-50";

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-bold">{title}</h1>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-card p-4 ${className}`}>
      {title ? <h2 className="mb-3 text-sm font-bold tracking-wide text-ink-2 uppercase">{title}</h2> : null}
      {children}
    </section>
  );
}

/**
 * docs/15 P2: tables on ≥ 768px; below that every row becomes a card (CSS only — see `.admin-table`
 * in globals.css): the first cell is the title line, the rest wrap as meta chips.
 */
export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="md:overflow-x-auto">
      <table className="admin-table w-full border-collapse md:min-w-[640px] text-left text-sm [&_td]:border-b [&_td]:border-line [&_td]:px-2 [&_td]:py-2 [&_th]:border-b [&_th]:border-line [&_th]:px-2 [&_th]:py-2 [&_th]:text-xs [&_th]:font-bold [&_th]:text-ink-2 [&_th]:uppercase">
        {children}
      </table>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "published" || status === "PAID"
      ? "bg-free-tint text-free"
      : status === "archived" || status === "FAILED" || status === "CHARGEDBACK"
        ? "bg-margin/10 text-margin"
        : "bg-paid-tint text-paid";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${tone}`}>{status}</span>;
}

/** Filter forms stay reachable while scrolling a long list (docs/15 P2). */
export const filterBarClass = "sticky top-0 z-20 -mx-4 mb-3 border-b border-line bg-card/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none";

/**
 * Server-side pagination (?page=) preserving other query params. Desktop: Previous / Next.
 * Phones: "Load more" — the next request returns pages 1…n+1 (?more=1, see listWindow()).
 */
export function Pagination({
  page,
  total,
  pageSize,
  base,
  query,
  more = false,
}: {
  page: number;
  total: number;
  pageSize: number;
  base: string;
  query: Record<string, string | undefined>;
  /** The list holds pages 1…page (phones' "Load more"). */
  more?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number, cumulative = false) => {
    const sp = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][]);
    sp.set("page", String(p));
    if (cumulative) sp.set("more", "1");
    return `${base}?${sp.toString()}`;
  };
  const shown = more ? Math.min(total, page * pageSize) : Math.min(total, page * pageSize) - (page - 1) * pageSize;
  return (
    <>
      <nav aria-label="More results" className="mt-3 flex flex-col items-center gap-2 text-sm text-ink-2 md:hidden">
        <span>
          {shown} of {total}
        </span>
        {page < pages && page < MAX_MORE_PAGES ? (
          <Link className={`${secondaryButtonClass} w-full`} href={href(page + 1, true)} scroll={false}>
            Load more
          </Link>
        ) : null}
      </nav>
      <nav className="mt-3 hidden items-center justify-between text-sm text-ink-2 md:flex">
      <span>
        {total} total · page {page} of {pages}
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link className={secondaryButtonClass} href={href(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className={secondaryButtonClass} href={href(page + 1)}>
            Next
          </Link>
        ) : null}
      </span>
    </nav>
    </>
  );
}

/** Phones' "Load more" stops after this many pages (then use filters). */
export const MAX_MORE_PAGES = 20;

export function Field({ label, error, hint, children, className = "" }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-bold text-ink-2 ${className}`}>
      {label}
      {children}
      {hint ? <span className="font-normal text-ink-2">{hint}</span> : null}
      {error ? <span className="font-semibold text-margin">{error}</span> : null}
    </label>
  );
}

export const formatLkr = (cents?: number | null) => (cents == null ? "" : `Rs. ${(cents / 100).toLocaleString("en-LK")}`);

export const formatDateTime = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" }) : "";

import Link from "next/link";

/**
 * docs/18 S6: year hubs, newest first — big tappable chips, always visible (no dropdown).
 * The newest year is the first link so crawlers and thumbs reach it first.
 */
export function YearChips({
  label,
  years,
  hrefOf,
  current,
}: {
  label: string;
  years: number[];
  hrefOf: (year: number) => string;
  current?: number;
}) {
  if (years.length === 0) return null;
  return (
    <nav aria-label={label} className="year-chips my-3">
      <p className="mb-1.5 text-xs font-bold tracking-wide text-ink-2 uppercase">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {years.map((y) => (
          <li key={y}>
            <Link
              href={hrefOf(y)}
              prefetch={false}
              aria-current={y === current ? "page" : undefined}
              className={`year-chip inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-bold ${
                y === current ? "border-ink bg-ink text-paper" : "border-ink/15 bg-white text-ink hover:border-ink/40"
              }`}
            >
              {y}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

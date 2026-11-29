import type { CSSProperties, ReactNode } from "react";

type ChoiceGridProps = {
  /** Rows on mobile (cards stretch to fill). */
  rows: number;
  /** Rows on ≥ sm, where cards sit 3 in a row by default. */
  rowsSm?: number;
  /** Tailwind column classes, e.g. "grid-cols-2 sm:grid-cols-5". */
  cols?: string;
  children: ReactNode;
};

/**
 * Zero-scroll grid (docs/03-ui-design.md §3). Lives inside <ZeroScrollShell>, which makes the
 * page exactly 100dvh; the grid takes the remaining height and splits it into equal rows.
 */
export function ChoiceGrid({ rows, rowsSm, cols = "grid-cols-1 sm:grid-cols-3", children }: ChoiceGridProps) {
  const style = { "--rows": rows, "--rows-sm": rowsSm ?? Math.ceil(rows / 3) } as CSSProperties;
  return (
    <main id="main" style={style} className={`zs-grid mx-auto w-full max-w-[960px] gap-2.5 px-3 py-2.5 ${cols}`}>
      {children}
    </main>
  );
}

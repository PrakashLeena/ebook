import type { ReactNode } from "react";

const LAYOUT = {
  /** 3 proportional cards: one centred column (max 440px) on phones, a row of 3 (max 1040px) on ≥ sm. */
  cards: "choice-cards",
  /** 5 streams: compact rows (max 520px) on phones, 3 + 2 centred medium cards on ≥ sm. */
  rows: "choice-rows",
  /** 5 grades: 2-column square-ish tiles (last one centred) on phones, one row of 5 on ≥ sm. */
  tiles: "choice-tiles",
} as const;

/**
 * Card group for the zero-scroll screens (docs/09 §A2). Cards keep natural sizes; the group is
 * centred inside <ZeroScrollShell>'s <main>, and only images shrink when height runs out.
 */
export function ChoiceGrid({ layout, children }: { layout: keyof typeof LAYOUT; children: ReactNode }) {
  return <div className={LAYOUT[layout]}>{children}</div>;
}

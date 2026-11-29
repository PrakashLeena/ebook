import type { CSSProperties } from "react";

/**
 * Active-pill background for equal-width segmented tabs: one absolutely positioned pill that
 * slides with a CSS transform (no JS animation library). The parent must be `relative` with a
 * 4px (p-1) inset; the tab buttons sit above it (`relative z-10`).
 */
export function SlidingIndicator({ index, count }: { index: number; count: number }) {
  const style = {
    width: `calc((100% - 8px) / ${count})`,
    transform: `translateX(${index * 100}%)`,
  } as CSSProperties;
  return (
    <span
      aria-hidden
      style={style}
      className="btn-primary pointer-events-none absolute inset-y-1 left-1 rounded-lg transition-transform duration-200 ease-out"
    />
  );
}

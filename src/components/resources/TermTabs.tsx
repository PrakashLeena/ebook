"use client";

import { SlidingIndicator } from "@/components/ui/SlidingIndicator";
import type { Term } from "@/shared/i18n/locales";

/** Three equal segmented tabs, always visible; the active pill slides between them. */
export function TermTabs({
  labels,
  active,
  onSelect,
  groupLabel,
}: {
  labels: Record<Term, string>;
  active: Term;
  onSelect: (term: Term) => void;
  groupLabel: string;
}) {
  return (
    <div role="tablist" aria-label={groupLabel} className="card relative mb-2.5 grid grid-cols-3 overflow-hidden rounded-xl p-1">
      <SlidingIndicator index={active - 1} count={3} />
      {([1, 2, 3] as const).map((term) => {
        const on = term === active;
        return (
          <button
            key={term}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(term)}
            className={`relative z-10 min-h-11 rounded-lg px-1 py-2 text-sm leading-tight font-bold transition-colors duration-200 ${on ? "text-white" : "text-ink-2"}`}
          >
            {labels[term]}
          </button>
        );
      })}
    </div>
  );
}

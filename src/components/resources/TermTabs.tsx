"use client";

import type { Term } from "@/lib/i18n/locales";

/** Three equal segmented tabs, always visible. */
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
    <div role="tablist" aria-label={groupLabel} className="mb-2.5 grid grid-cols-3 overflow-hidden rounded-xl border border-line bg-card">
      {([1, 2, 3] as const).map((term) => {
        const on = term === active;
        return (
          <button
            key={term}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(term)}
            className={`min-h-12 px-1 py-2 text-sm leading-tight font-bold ${on ? "bg-ink text-white" : "text-ink-2"}`}
          >
            {labels[term]}
          </button>
        );
      })}
    </div>
  );
}

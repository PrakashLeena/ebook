"use client";

import { ScrollRow } from "@/components/ui/ScrollRow";

export type Chip = { key: string; label: string };

/** Horizontally scrollable filter chips; the first chip is "All" (key ""). Instant, client-side. */
export function FilterChips({
  chips,
  active,
  onSelect,
  groupLabel,
}: {
  chips: Chip[];
  active: string;
  onSelect: (key: string) => void;
  groupLabel: string;
}) {
  return (
    <ScrollRow role="group" activeKey={active} aria-label={groupLabel} className="-mx-4 mb-2 flex gap-2 px-4 pb-1">
      {chips.map((chip) => {
        const on = chip.key === active;
        return (
          <button
            key={chip.key || "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(chip.key)}
            className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
              on ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"
            }`}
          >
            {chip.label}
          </button>
        );
      })}
    </ScrollRow>
  );
}

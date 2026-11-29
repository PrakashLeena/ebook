"use client";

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
    <div role="group" aria-label={groupLabel} className="no-scrollbar -mx-3 mb-2 flex gap-2 overflow-x-auto px-3 pb-1">
      {chips.map((chip) => {
        const on = chip.key === active;
        return (
          <button
            key={chip.key || "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(chip.key)}
            className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap ${
              on ? "border-ink bg-ink text-white" : "border-line bg-card text-ink-2"
            }`}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

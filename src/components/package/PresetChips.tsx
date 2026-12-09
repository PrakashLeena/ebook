"use client";

export type PresetOption = { slug: string; name: string; subjectIds: string[] };

/** Always-visible preset chips + "Custom". */
export function PresetChips({
  presets,
  active,
  customLabel,
  onSelect,
  groupLabel,
}: {
  presets: PresetOption[];
  active: string | null;
  customLabel: string;
  onSelect: (slug: string | null) => void;
  groupLabel: string;
}) {
  const chip = (key: string | null, label: string) => {
    const on = active === key;
    return (
      <button
        key={key ?? "custom"}
        type="button"
        aria-pressed={on}
        onClick={() => onSelect(key)}
        className={`pkg-chip min-h-10 rounded-full border px-3 text-[13px] font-semibold ${
          on ? "border-ink bg-ink text-white" : "border-line bg-paper text-ink"
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label={groupLabel} className="mb-2.5 flex flex-wrap gap-1.5">
      {presets.map((p) => chip(p.slug, p.name))}
      {chip(null, customLabel)}
    </div>
  );
}

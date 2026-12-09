"use client";

import { Check, Download, Package, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { SlidingIndicator } from "@/components/ui/SlidingIndicator";
import { Spinner } from "@/components/ui/Spinner";
import { formatBytes } from "@/lib/format";

import { PackageStatus, type PackageStatusStrings } from "./PackageStatus";
import { type PresetOption, PresetChips } from "./PresetChips";
import {
  type PackageErrorStrings,
  usePackageRequest,
} from "./usePackageRequest";

export type PackageStat = {
  subjectId: string;
  year: number;
  files: number;
  bytes: number;
};

export type PackageBuilderStrings = PackageStatusStrings &
  PackageErrorStrings & {
    buildPackage: string;
    presets: string;
    custom: string;
    selectSubjects: string;
    singleYear: string;
    yearRange: string;
    year: string;
    fromYear: string;
    toYear: string;
    downloadZip: string;
    /** Already-localised templates with {n}. */
    subjectsCount: string;
    close: string;
  };

/** Popover x: right-aligned to the anchor when it fits, always ≥ 8px inside the viewport. */
export function clampLeft(
  anchorRight: number,
  width: number,
  viewport: number,
  margin = 8,
): number {
  return Math.round(
    Math.min(Math.max(margin, anchorRight - width), viewport - width - margin),
  );
}

/** Same limits as POST /api/package (docs/04-downloads.md §4). */
const MAX_SUBJECTS = 6;
const MAX_RANGE_YEARS = 15;

const fill = (template: string, n: number) =>
  template.replace("{n}", String(n));

/**
 * Package Builder (docs/03-ui-design.md §4.1, docs/19 T2): a slim bar (≤ 64px) with the live
 * "N files · X MB" summary and a Download ZIP button; the builder (preset chips, subjects in 2
 * columns, year range on one row, Turnstile + button) opens in the top layer — a bottom sheet on
 * phones, a ≤ 420px popover anchored under the button and clamped to the viewport on ≥ 640px. Only free past papers count toward the summary; paid matches are
 * listed after the request as "buy separately" (POST /api/package { kind: "package" }).
 */
export function PackageBuilder({
  subjects,
  presets,
  stats,
  level,
  stream,
  medium,
  siteKey,
  strings,
}: {
  subjects: { id: string; name: string }[];
  presets: PresetOption[];
  stats: PackageStat[];
  level: "al" | "ol";
  stream?: string;
  medium: string;
  siteKey: string | undefined;
  strings: PackageBuilderStrings;
}) {
  const { state, start, onToken, widgetKey } = usePackageRequest(strings);
  const busy = state.status === "verify" || state.status === "preparing";
  const available = useMemo(
    () => new Set(subjects.map((s) => s.id)),
    [subjects],
  );
  const usablePresets = useMemo(
    () =>
      presets
        .map((p) => ({
          ...p,
          subjectIds: p.subjectIds.filter((id) => available.has(id)),
        }))
        .filter((p) => p.subjectIds.length > 0),
    [presets, available],
  );

  const years = useMemo(
    () => [...new Set(stats.map((s) => s.year))].sort((a, b) => b - a),
    [stats],
  );
  const latest = years[0] ?? new Date().getFullYear();

  const [preset, setPreset] = useState<string | null>(
    usablePresets[0]?.slug ?? null,
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(usablePresets[0]?.subjectIds ?? []),
  );
  const [mode, setMode] = useState<"single" | "range">("range");
  const [year, setYear] = useState(latest);
  // Default "from": the oldest year that exists within the last 4 (a value the <select> offers).
  const [from, setFrom] = useState(years.filter((y) => y >= latest - 3).at(-1) ?? latest);
  const [to, setTo] = useState(latest);

  const choosePreset = (slug: string | null) => {
    setPreset(slug);
    const p = usablePresets.find((x) => x.slug === slug);
    if (p) setSelected(new Set(p.subjectIds));
  };

  const toggle = (id: string) => {
    setPreset(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_SUBJECTS) next.add(id);
      return next;
    });
  };

  const [lo, hi] =
    mode === "single" ? [year, year] : [Math.min(from, to), Math.max(from, to)];
  const summary = stats
    .filter((s) => selected.has(s.subjectId) && s.year >= lo && s.year <= hi)
    .reduce(
      (acc, s) => ({ files: acc.files + s.files, bytes: acc.bytes + s.bytes }),
      { files: 0, bytes: 0 },
    );
  const rangeTooWide = mode === "range" && hi - lo > MAX_RANGE_YEARS;

  const select =
    "min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 text-sm font-semibold text-ink focus-visible:outline-focus";
  const yearOptions = years.length > 0 ? years : [latest];
  const summaryText = [
    fill(strings.subjectsCount, selected.size),
    lo === hi ? String(lo) : `${lo}–${hi}`,
    fill(strings.filesCount, summary.files),
    summary.bytes > 0 ? `~${formatBytes(summary.bytes)}` : "0 MB",
  ].join(" · ");

  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const place = useCallback(() => {
    const el = panel.current;
    const b = opener.current?.getBoundingClientRect();
    if (!el || !b) return;
    if (!window.matchMedia("(min-width: 640px)").matches) {
      el.style.removeProperty("top");
      el.style.removeProperty("left");
      return;
    }
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const width = Math.min(420, vw - 16);
    // Under the button when it fits; otherwise shifted up just enough to be fully on screen
    // (never squeezed), scrolling inside only if taller than the viewport.
    el.style.maxHeight = `${vh - 16}px`;
    const h = Math.min(el.scrollHeight, vh - 16);
    el.style.top = `${Math.round(Math.max(8, Math.min(b.bottom + 6, vh - 8 - h)))}px`;
    el.style.left = `${clampLeft(b.right, width, vw)}px`;
  }, []);

  // Measure once open (height is known only then) and follow scroll/resize while open.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let open = false;
    const onToggle = (e: Event) => {
      open = (e as ToggleEvent).newState === "open";
      if (open) place();
    };
    const follow = () => {
      if (open) place();
    };
    el.addEventListener("toggle", onToggle);
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, { passive: true });
    return () => {
      el.removeEventListener("toggle", onToggle);
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", follow);
    };
  }, [place]);

  return (
    <section
      aria-labelledby="pkg-title"
      className="pkg-bar card mt-4 flex min-h-14 items-center gap-2 rounded-xl border border-line py-1.5 pr-1.5 pl-3"
    >
      <Package aria-hidden size={20} className="shrink-0 text-ink" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h2
          id="pkg-title"
          className="truncate text-[15px] leading-tight font-bold"
        >
          {strings.buildPackage}
        </h2>
        <p
          className="truncate text-xs text-ink-2 tabular-nums"
          data-pkg-summary
        >
          {summaryText}
        </p>
      </div>
      <button
        ref={opener}
        type="button"
        popoverTarget={panelId}
        onClick={place}
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] btn-primary px-3 text-[13px] font-bold"
      >
        {busy ? <Spinner size={16} /> : <Download aria-hidden size={16} />}
        {strings.downloadZip}
      </button>

      <div
        ref={panel}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-labelledby={`${panelId}-h`}
        className="zip-sheet pkg-popover m-0 flex-col border border-line bg-card p-3 text-[13px] text-ink shadow-xl sm:p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3
            id={`${panelId}-h`}
            className="flex items-center gap-2 text-base font-extrabold"
          >
            <Package aria-hidden size={18} />
            {strings.buildPackage}
          </h3>
          <button
            type="button"
            popoverTarget={panelId}
            popoverTargetAction="hide"
            aria-label={strings.close}
            className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-paper hover:text-ink"
          >
            <X aria-hidden size={18} />
          </button>
        </div>

        <PresetChips
          presets={usablePresets}
          active={preset}
          customLabel={strings.custom}
          onSelect={choosePreset}
          groupLabel={strings.presets}
        />

        <fieldset className="mb-2.5">
          <legend className="sr-only">{strings.selectSubjects}</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {subjects.map((s) => {
              const on = selected.has(s.id);
              return (
                <label
                  key={s.id}
                  className={`pkg-subject flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-[10px] border p-2 text-[13px] leading-tight font-semibold wrap-anywhere ${
                    on ? "border-ink bg-al-tint" : "border-line"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={on}
                    onChange={() => toggle(s.id)}
                  />
                  <span
                    aria-hidden
                    className={`grid size-4 shrink-0 place-items-center rounded border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-focus ${
                      on ? "border-ink bg-ink text-white" : "border-ink-2"
                    }`}
                  >
                    {on ? <Check size={12} strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">{s.name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div
          role="radiogroup"
          className="relative mb-2.5 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-card p-1"
        >
          <SlidingIndicator index={mode === "single" ? 0 : 1} count={2} />
          {(["single", "range"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`relative z-10 min-h-10 rounded-lg px-1 text-sm font-bold transition-colors duration-200 ${mode === m ? "text-white" : "text-ink-2"}`}
            >
              {m === "single" ? strings.singleYear : strings.yearRange}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-line p-2 text-[13px]">
          {mode === "single" ? (
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span>{strings.year}</span>
              <select
                className={select}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="shrink-0">{strings.fromYear}</span>
                <select
                  className={select}
                  value={from}
                  onChange={(e) => setFrom(Number(e.target.value))}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="shrink-0">{strings.toYear}</span>
                <select
                  className={select}
                  value={to}
                  onChange={(e) => setTo(Number(e.target.value))}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>

        <p
          key={summaryText}
          className="pkg-count my-2 text-[12.5px] font-semibold text-ink tabular-nums"
          aria-live="polite"
        >
          {summaryText}
        </p>

        <button
          type="button"
          disabled={busy || rangeTooWide || summary.files === 0}
          onClick={() =>
            start({
              kind: "package",
              level,
              ...(stream ? { stream } : {}),
              subjectIds: [...selected],
              medium,
              mode,
              ...(mode === "single" ? { year } : { fromYear: lo, toYear: hi }),
            })
          }
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] btn-primary px-4 font-bold disabled:opacity-50"
        >
          {busy ? <Spinner size={18} /> : <Download aria-hidden size={18} />}
          {strings.downloadZip}
        </button>
        <div className="mt-2.5">
          <PackageStatus
            state={state}
            widgetKey={widgetKey}
            onToken={onToken}
            siteKey={siteKey}
            lang={medium}
            strings={strings}
          />
        </div>
      </div>
    </section>
  );
}

"use client";

import { Download, Package, X } from "lucide-react";
import { type ReactNode, useCallback, useId, useRef, useState } from "react";

import { Spinner } from "@/components/ui/Spinner";
import { PackageStatus, type PackageStatusStrings } from "@/components/package/PackageStatus";
import { type PackageErrorStrings, usePackageRequest } from "@/components/package/usePackageRequest";
import { formatBytes } from "@/lib/format";

export type YearRangeStrings = PackageStatusStrings &
  PackageErrorStrings & {
    yearRange: string;
    fromYear: string;
    toYear: string;
    downloadZip: string;
    presets: string;
    /** Template with {n}. */
    lastNYears: string;
    allYears: string;
    close: string;
  };

/** Free files per year in this tab (for the "~N files · X MB" summary before starting). */
export type YearStat = { year: number; files: number; bytes: number };

/** Same cap as POST /api/package (docs/04-downloads.md §4): at most 16 years in one ZIP. */
const MAX_SPAN = 15;

/**
 * docs/18 S4: a slim one-row bar — "📦 ZIP" + the selected range summary. The builder (quick picks
 * + From/To) opens in a bottom sheet on phones and a popover under the bar on desktop (Popover API:
 * top layer, light dismiss, Esc) — nothing in the page flow moves. → POST /api/package { kind: "range" }.
 */
export function YearRangeDownload({
  stats,
  subjectId,
  categoryId,
  medium,
  siteKey,
  strings,
  trailing,
}: {
  stats: YearStat[];
  subjectId: string;
  categoryId: string;
  medium: string;
  siteKey: string | undefined;
  strings: YearRangeStrings;
  /** Rendered at the bar's right end (e.g. the grid ⇄ list toggle). */
  trailing?: ReactNode;
}) {
  const years = [...new Set(stats.map((s) => s.year))].sort((a, b) => a - b);
  const min = years[0] ?? 0;
  const max = years.at(-1) ?? min;
  const [from, setFrom] = useState(Math.max(min, max - 9));
  const [to, setTo] = useState(max);
  const { state, start, onToken, widgetKey } = usePackageRequest(strings);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  /** Desktop: place the popover under the bar (phones use the CSS bottom sheet). */
  const place = useCallback(() => {
    const el = panel.current;
    const anchor = bar.current;
    if (!el || !anchor) return;
    if (!window.matchMedia("(min-width: 640px)").matches) {
      el.style.removeProperty("top");
      el.style.removeProperty("left");
      return;
    }
    const r = anchor.getBoundingClientRect();
    const width = Math.min(26 * 16, window.innerWidth - 16);
    el.style.top = `${Math.round(r.bottom + 6)}px`;
    el.style.left = `${Math.round(Math.max(8, Math.min(r.left, window.innerWidth - width - 8)))}px`;
  }, []);

  if (years.length < 2) return trailing ? <div className="my-2 flex justify-end">{trailing}</div> : null;

  const inRange = stats.filter((s) => s.year >= from && s.year <= to);
  const files = inRange.reduce((n, s) => n + s.files, 0);
  const bytes = inRange.reduce((n, s) => n + s.bytes, 0);
  const busy = state.status === "verify" || state.status === "preparing";
  const summary = `${from === to ? from : `${from}–${to}`} · ${strings.filesCount.replace("{n}", String(files))} · ~${formatBytes(Math.max(bytes, 1))}`;

  const pick = (f: number, t: number) => {
    setFrom(Math.max(f, t - MAX_SPAN));
    setTo(t);
  };
  const presets = [
    { key: "5", label: strings.lastNYears.replace("{n}", "5"), f: Math.max(min, max - 4) },
    { key: "10", label: strings.lastNYears.replace("{n}", "10"), f: Math.max(min, max - 9) },
    { key: "all", label: strings.allYears, f: min },
  ].filter((p, i, all) => all.findIndex((q) => q.f === p.f) === i);

  const select =
    "min-h-11 w-full rounded-lg border border-line bg-paper px-2 text-sm font-semibold text-ink focus-visible:outline-focus";

  return (
    <>
      <div ref={bar} className="zip-bar mt-1.5 mb-1 flex min-h-12 items-center gap-2 rounded-xl border border-line bg-card py-1 pr-1 pl-1">
        <button
          type="button"
          popoverTarget={panelId}
          onClick={place}
          className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] btn-primary px-3 text-[13px] font-bold"
        >
          {busy ? <Spinner size={16} /> : <Package aria-hidden size={16} />}
          ZIP
        </button>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-2 tabular-nums">{summary}</span>
        {trailing}
      </div>

      <div
        ref={panel}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-label={strings.downloadZip}
        className="zip-sheet m-0 flex-col gap-3 border border-line bg-card p-4 text-[13px] text-ink shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">{strings.downloadZip}</h2>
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

        <div role="group" aria-label={strings.presets} className="flex flex-wrap gap-1.5">
          {presets.map((p) => {
            const on = from === p.f && to === max;
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={on}
                disabled={busy}
                onClick={() => pick(p.f, max)}
                className={`min-h-10 rounded-full border px-3 text-[13px] font-semibold ${on ? "border-ink bg-ink text-white" : "border-line bg-paper text-ink"}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <fieldset className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <legend className="mb-1 font-semibold">{strings.yearRange}</legend>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-ink-2">{strings.fromYear}</span>
            <select
              className={select}
              value={from}
              disabled={busy}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFrom(v);
                if (v > to) setTo(v);
                else if (to - v > MAX_SPAN) setTo(v + MAX_SPAN);
              }}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <span aria-hidden className="pb-3">
            –
          </span>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-ink-2">{strings.toYear}</span>
            <select
              className={select}
              value={to}
              disabled={busy}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTo(v);
                if (v < from) setFrom(v);
                else if (v - from > MAX_SPAN) setFrom(v - MAX_SPAN);
              }}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <p className="text-xs text-ink-2 tabular-nums">{summary}</p>
        <button
          type="button"
          disabled={busy || files === 0}
          onClick={() => start({ kind: "range", subjectId, categoryId, medium, fromYear: from, toYear: to })}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl btn-primary px-4 text-sm font-bold disabled:opacity-50"
        >
          {busy ? <Spinner size={18} /> : <Download aria-hidden size={18} />}
          {strings.downloadZip}
        </button>
        <PackageStatus state={state} widgetKey={widgetKey} onToken={onToken} siteKey={siteKey} lang={medium} strings={strings} />
      </div>
    </>
  );
}

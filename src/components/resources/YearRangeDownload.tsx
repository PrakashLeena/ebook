"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { Spinner } from "@/components/ui/Spinner";
import { PackageStatus, type PackageStatusStrings } from "@/components/package/PackageStatus";
import { type PackageErrorStrings, usePackageRequest } from "@/components/package/usePackageRequest";
import { formatBytes } from "@/lib/format";

export type YearRangeStrings = PackageStatusStrings &
  PackageErrorStrings & { yearRange: string; fromYear: string; toYear: string; downloadZip: string };

/** Free files per year in this tab (for the "~N files · X MB" summary before starting). */
export type YearStat = { year: number; files: number; bytes: number };

/**
 * "Download a range: From [2015▾] To [2024▾] [⬇ ZIP]" (docs/03-ui-design.md §4.2).
 * Native selects (best mobile UX) → POST /api/package { kind: "range" } via usePackageRequest.
 */
export function YearRangeDownload({
  stats,
  subjectId,
  categoryId,
  medium,
  siteKey,
  strings,
}: {
  stats: YearStat[];
  subjectId: string;
  categoryId: string;
  medium: string;
  siteKey: string | undefined;
  strings: YearRangeStrings;
}) {
  const years = [...new Set(stats.map((s) => s.year))].sort((a, b) => a - b);
  const min = years[0] ?? 0;
  const max = years.at(-1) ?? min;
  const [from, setFrom] = useState(Math.max(min, max - 9));
  const [to, setTo] = useState(max);
  const { state, start, onToken, widgetKey } = usePackageRequest(strings);

  if (years.length < 2) return null;

  const inRange = stats.filter((s) => s.year >= from && s.year <= to);
  const files = inRange.reduce((n, s) => n + s.files, 0);
  const bytes = inRange.reduce((n, s) => n + s.bytes, 0);
  const busy = state.status === "verify" || state.status === "preparing";

  const select =
    "min-h-11 rounded-lg border border-line bg-paper px-2 text-sm font-semibold text-ink focus-visible:outline-focus";

  return (
    <div className="card my-2.5 flex flex-col gap-2 rounded-xl p-2.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{strings.yearRange}:</span>
        <label className="flex items-center gap-1.5">
          <span className="sr-only">{strings.fromYear}</span>
          <select
            className={select}
            value={from}
            disabled={busy}
            onChange={(e) => {
              const v = Number(e.target.value);
              setFrom(v);
              if (v > to) setTo(v);
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <span aria-hidden>–</span>
        <label className="flex items-center gap-1.5">
          <span className="sr-only">{strings.toYear}</span>
          <select
            className={select}
            value={to}
            disabled={busy}
            onChange={(e) => {
              const v = Number(e.target.value);
              setTo(v);
              if (v < from) setFrom(v);
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={busy || files === 0}
          onClick={() => start({ kind: "range", subjectId, categoryId, medium, fromYear: from, toYear: to })}
          className="ml-auto flex min-h-11 items-center gap-1.5 rounded-[10px] btn-primary px-3.5 text-sm font-bold disabled:opacity-50"
        >
          {busy ? <Spinner size={16} /> : <Download aria-hidden size={16} />}
          {strings.downloadZip}
        </button>
      </div>
      <p className="text-xs text-ink-2">
        {strings.filesCount.replace("{n}", String(files))} · ~{formatBytes(Math.max(bytes, 1))}
      </p>
      <PackageStatus state={state} widgetKey={widgetKey} onToken={onToken} siteKey={siteKey} lang={medium} strings={strings} />
    </div>
  );
}

"use client";

import { Package } from "lucide-react";

import { PackageStatus, type PackageStatusStrings } from "@/components/package/PackageStatus";
import { type PackageErrorStrings, usePackageRequest } from "@/components/package/usePackageRequest";
import { Spinner } from "@/components/ui/Spinner";

export type YearZipStrings = PackageStatusStrings & PackageErrorStrings & { label: string };

/**
 * "Download all parts of 2023 (ZIP)" on a resource page (docs/09 §B3): the existing
 * /api/package year-range request with from = to = this year (free files only, Turnstile).
 */
export function YearZipButton({
  subjectId,
  categoryId,
  medium,
  year,
  siteKey,
  strings,
}: {
  subjectId: string;
  categoryId: string;
  medium: string;
  year: number;
  siteKey: string | undefined;
  strings: YearZipStrings;
}) {
  const { state, start, onToken, widgetKey } = usePackageRequest(strings);
  const busy = state.status === "verify" || state.status === "preparing";
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => start({ kind: "range", subjectId, categoryId, medium, fromYear: year, toYear: year })}
        className="card row-lift flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold disabled:opacity-60"
      >
        {busy ? <Spinner size={16} /> : <Package aria-hidden size={16} />}
        {strings.label}
      </button>
      <PackageStatus state={state} widgetKey={widgetKey} onToken={onToken} siteKey={siteKey} lang={medium} strings={strings} />
    </div>
  );
}

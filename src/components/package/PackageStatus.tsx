"use client";

import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";

import { Turnstile } from "@/components/ui/Turnstile";
import { formatBytes } from "@/lib/format";

import type { PackageState, SkippedPaid } from "./usePackageRequest";

export type PackageStatusStrings = {
  preparingZip: string;
  preparingHint: string;
  zipReady: string;
  downloadAgain: string;
  buySeparately: string;
  noFreeInRange: string;
  buy: string;
  filesCount: string; // "~{n} files"
};

/** Turnstile + preparing / ready / error / empty states, plus the "buy separately" list. */
export function PackageStatus({
  state,
  widgetKey,
  onToken,
  siteKey,
  lang,
  strings,
}: {
  state: PackageState;
  widgetKey: number;
  onToken: (token: string | null) => void;
  siteKey: string | undefined;
  lang: string;
  strings: PackageStatusStrings;
}) {
  const result = "result" in state ? state.result : undefined;

  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      {state.status === "verify" && siteKey ? (
        <Turnstile key={widgetKey} siteKey={siteKey} action="package" lang={lang} onToken={onToken} />
      ) : null}

      {state.status === "preparing" ? (
        <p className="flex items-start gap-2 text-sm">
          <LoaderCircle aria-hidden size={18} className="mt-0.5 shrink-0 animate-spin" />
          <span>
            <strong>{strings.preparingZip}</strong> {strings.preparingHint}
          </span>
        </p>
      ) : null}

      {state.status === "ready" ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-free">
          <CircleCheck aria-hidden size={18} />
          <strong>{strings.zipReady}</strong>
          <span className="text-ink-2">
            {strings.filesCount.replace("{n}", String(state.result.fileCount)).replace("~", "")} · {formatBytes(state.result.sizeBytes)}
          </span>
          {state.result.url ? (
            <a href={state.result.url} className="font-semibold text-ink underline">
              {strings.downloadAgain}
            </a>
          ) : null}
        </p>
      ) : null}

      {state.status === "empty" ? <p className="text-sm text-ink-2">{strings.noFreeInRange}</p> : null}

      {state.status === "error" ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-margin">
          <TriangleAlert aria-hidden size={16} />
          {state.message}
        </p>
      ) : null}

      {result && result.skippedPaid.length > 0 ? <SkippedPaidList items={result.skippedPaid} lang={lang} strings={strings} /> : null}
    </div>
  );
}

function SkippedPaidList({ items, lang, strings }: { items: SkippedPaid[]; lang: string; strings: PackageStatusStrings }) {
  return (
    <div className="rounded-[10px] border border-paid/40 bg-paid-tint p-2.5 text-sm">
      <p className="mb-1.5 font-semibold">{strings.buySeparately}</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1">{item.title}</span>
            {item.price ? <span className="shrink-0 font-bold text-paid">{item.price}</span> : null}
            <a
              href={`/${lang}/checkout/${item.id}`}
              rel="nofollow"
              className="grid min-h-9 shrink-0 place-items-center rounded-lg bg-paid px-2.5 text-xs font-bold text-white"
            >
              {strings.buy}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

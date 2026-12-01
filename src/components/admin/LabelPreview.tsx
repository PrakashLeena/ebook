"use client";

import { STREAM } from "@/shared/i18n/dictionary";
import type { Labels } from "@/shared/i18n/labels";
import type { L3, Stream } from "@/shared/i18n/locales";

/** Live trilingual preview of the generated titles (mockup screen 8, right panel). */
export function LabelPreview({
  labels,
  customTitle,
  subjectName,
  streams,
}: {
  labels: Labels | null;
  customTitle?: L3;
  subjectName?: string;
  streams: Stream[];
}) {
  const rows: [string, keyof L3][] = [
    ["ENGLISH", "en"],
    ["SINHALA", "si"],
    ["TAMIL", "ta"],
  ];
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-xs font-bold tracking-wide text-ink-2 uppercase">Auto-generated titles</h2>
      {labels ? (
        <>
          {rows.map(([label, lang]) => (
            <div key={lang} className="rounded-lg border border-line bg-card p-2.5 text-sm">
              <small className="mb-0.5 block text-[11px] font-bold text-margin">{label}</small>
              <span lang={lang}>{customTitle?.[lang] || labels.title[lang]}</span>
              {customTitle?.[lang] ? <small className="mt-1 block text-[11px] text-ink-2">Generated: {labels.title[lang]}</small> : null}
            </div>
          ))}
          <div className="rounded-lg border border-line bg-card p-2.5 text-xs">
            <p>
              <b>Slug:</b> <code className="break-all">{labels.slug}</code>
            </p>
            <p>
              <b>File name:</b> <code className="break-all">{labels.fileName}</code>
            </p>
            {streams.length > 0 ? (
              <p className="mt-1">
                <b>Appears in:</b> {streams.map((s) => STREAM[s].en).join(", ")} → {subjectName}
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-2">Choose medium, level, subject and category to see the titles.</p>
      )}
    </div>
  );
}

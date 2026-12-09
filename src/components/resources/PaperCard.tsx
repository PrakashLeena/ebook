import { Download, Eye } from "lucide-react";
import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { DownloadButton } from "./DownloadButton";
import { PaidAction } from "./Entitlements";
import { PaperCover } from "./PaperCover";
import type { RowStrings } from "./ResourceRow";

/**
 * Compact paper card (docs/14 R5.1, docs/18 S4): text cover with a coloured type chip, one meta
 * line (Part · size) and one action (Download, or Buy). The full name is the link's `title` (hover / long-press).
 * In list view (<html data-papers-view="list">) the same markup becomes a compact row (CSS).
 */
export function PaperCard({ row, lang, strings }: { row: RowView; lang: Lang; strings: RowStrings }) {
  return (
    <li className="card paper-card flex min-w-0 flex-col overflow-hidden rounded-xl">
      <div className="paper-card__cover relative">
        <Link href={row.href} prefetch={false} title={row.label} className="paper-cover-link block">
          <PaperCover {...row.cover} lang={lang} />
          <span className="sr-only">{row.label}</span>
        </Link>
        {row.elaborationHref ? (
          <Link href={row.elaborationHref} prefetch={false} className="elab-chip paper-card__elab">
            {strings.elabAvailable}
          </Link>
        ) : null}
        {!row.isPaid ? (
          /* Touch screens (no hover): a small 👁 on the cover's corner opens the in-page preview. */
          <Link href={`${row.href}#preview`} prefetch={false} className="paper-card__eye" aria-label={`${strings.preview}: ${row.label}`} title={strings.preview}>
            <Eye aria-hidden size={15} />
          </Link>
        ) : null}
        {!row.isPaid ? (
          /* docs/18 S3: mouse users get Preview + Download on hover; hidden on touch screens. */
          <div className="paper-card__hover" aria-hidden>
            <a href={`${row.href}#preview`} tabIndex={-1}>
              <Eye size={14} />
              <span>{strings.preview}</span>
            </a>
            <a href={`/api/download/${row.id}`} rel="nofollow" tabIndex={-1}>
              <Download size={14} />
              <span>{strings.download}</span>
            </a>
          </div>
        ) : null}
      </div>
      <div className="paper-card__body flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
        {/* docs/18 S4: one meta line — Part · size (the coloured type chip is on the cover). */}
        <Link href={row.href} prefetch={false} title={row.label} className="paper-card__meta truncate text-[11px] leading-snug font-semibold text-ink-2 hover:underline">
          {row.label}
          {row.isPaid ? <span className="paper-card__size"> · {row.size}</span> : null}
        </Link>
        <div className="paper-card__action mt-auto">
          {row.isPaid ? (
            <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
          ) : (
            <DownloadButton id={row.id} href={row.downloadHref} label={row.label} size={row.size} strings={strings} />
          )}
        </div>
      </div>
    </li>
  );
}

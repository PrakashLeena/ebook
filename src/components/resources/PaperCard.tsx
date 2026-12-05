import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { DownloadButton } from "./DownloadButton";
import { PaidAction } from "./Entitlements";
import { PaperCover } from "./PaperCover";
import type { RowStrings } from "./ResourceRow";

/**
 * Compact paper card (docs/14 R5.1): text cover, one meta line (Part / source · pages) and one
 * action (download with size, or Buy). The full name is the link's `title` (hover / long-press).
 * In list view (<html data-papers-view="list">) the same markup becomes a compact row (CSS).
 */
export function PaperCard({ row, lang, strings }: { row: RowView; lang: Lang; strings: RowStrings }) {
  return (
    <li className="card paper-card flex min-w-0 flex-col overflow-hidden rounded-xl">
      <Link href={row.href} prefetch={false} title={row.label} className="paper-cover-link block">
        <PaperCover {...row.cover} lang={lang} />
        <span className="sr-only">{row.label}</span>
      </Link>
      <div className="paper-card__body flex min-w-0 flex-1 flex-col gap-1 pt-1.5">
        <Link href={row.href} prefetch={false} title={row.label} className="paper-card__meta truncate text-[11px] leading-snug font-semibold text-ink-2 hover:underline">
          {row.label}
          {row.pages ? <span className="paper-card__pages"> · {row.isPaid ? row.meta : row.metaNoSize}</span> : null}
        </Link>
        {row.elaborationHref ? (
          <Link href={row.elaborationHref} prefetch={false} className="elab-chip">
            {strings.elabAvailable}
          </Link>
        ) : null}
        <div className="paper-card__action mt-auto">
          {row.isPaid ? (
            <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
          ) : (
            <DownloadButton id={row.id} label={row.label} size={row.size} strings={strings} />
          )}
        </div>
      </div>
    </li>
  );
}

import { Eye } from "lucide-react";
import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { DownloadButton } from "./DownloadButton";
import { PaidAction } from "./Entitlements";
import { PaperCover } from "./PaperCover";
import type { RowStrings } from "./ResourceRow";

/**
 * One file inside a year card (docs/20 U2): 48 px thumbnail, its name (Past Paper / Marking Scheme…),
 * a Preview eye and the one-tap Download (or Buy for paid files). Names come from the row label.
 */
export function YearPaperRow({ row, lang, strings }: { row: RowView; lang: Lang; strings: RowStrings }) {
  return (
    <li className="year-row flex min-w-0 items-center gap-2.5" data-year-row data-year={row.year ?? ""} data-part={row.part ?? ""}>
      <Link href={row.href} prefetch={false} title={row.label} className="year-row__thumb shrink-0">
        <PaperCover {...row.cover} lang={lang} />
        <span className="sr-only">{row.label}</span>
      </Link>
      <Link href={row.href} prefetch={false} title={row.label} className="year-row__name min-w-0 flex-1 text-[13px] leading-snug font-semibold hover:underline">
        {row.label}
        {row.isPaid ? <span className="block text-[11px] font-normal text-ink-2">{row.size}</span> : null}
        {row.isNew ? <span className="year-row__new ml-1.5 inline-block align-middle">{strings.newBadge}</span> : null}
      </Link>
      {!row.isPaid ? (
        <Link href={`${row.href}#preview`} prefetch={false} className="year-row__eye" aria-label={`${strings.preview}: ${row.label}`} title={strings.preview}>
          <Eye aria-hidden size={18} />
        </Link>
      ) : null}
      {row.isPaid ? (
        <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
      ) : (
        <DownloadButton id={row.id} href={row.downloadHref} label={row.label} size={row.size} strings={strings} />
      )}
    </li>
  );
}

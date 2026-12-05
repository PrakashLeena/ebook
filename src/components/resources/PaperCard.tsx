import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { DownloadButton } from "./DownloadButton";
import { PaidAction } from "./Entitlements";
import { PaperCover } from "./PaperCover";
import type { RowStrings } from "./ResourceRow";

export function PaperCard({ row, lang, strings }: { row: RowView; lang: Lang; strings: RowStrings }) {
  return (
    <li className="card paper-card flex min-w-0 flex-col overflow-hidden rounded-xl">
      <Link href={row.href} prefetch={false} className="paper-cover-link block">
        <PaperCover {...row.cover} lang={lang} />
        <span className="sr-only">{row.label}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
        <Link href={row.href} prefetch={false} title={row.label} className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere hover:underline">
          {row.label}
        </Link>
        <p className="text-xs text-ink-2">{row.isPaid ? row.meta : row.metaNoSize}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 pt-1.5">
          {row.isPaid ? (
            <>
              {row.price ? <Badge kind="paid">{row.price}</Badge> : <span />}
              <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
            </>
          ) : (
            <>
              <Badge kind="free">{strings.free}</Badge>
              <DownloadButton id={row.id} label={row.label} size={row.size} strings={strings} />
            </>
          )}
        </div>
      </div>
    </li>
  );
}

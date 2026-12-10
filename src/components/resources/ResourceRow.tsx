import { FileText } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import type { RowView } from "@/lib/i18n/rowLabel";

import { DownloadButton } from "./DownloadButton";
import { PaidAction, type PaidActionStrings } from "./Entitlements";

export type RowStrings = PaidActionStrings & { free: string; downloadStarted: string; elabAvailable: string; preview: string; newBadge: string };

/**
 * One paper: name + meta, Free/price badge, and Download (free, icon + size) or Buy (paid).
 * Download goes through /api/download/:id — never a direct file URL — so it is counted and
 * rate-limited; it works without JS and hands off to the phone's download manager.
 */
export function ResourceRow({ row, lang, strings }: { row: RowView; lang: string; strings: RowStrings }) {
  return (
    <li className="card row-lift flex min-h-[60px] items-center gap-2.5 rounded-xl px-3 py-2.5">
      <FileText aria-hidden size={18} className="shrink-0 text-ink-2" />
      <div className="min-w-0 flex-1">
        {/* The title opens the paper's own page; the button stays a one-tap download (docs/09 §B3). */}
        <Link href={row.href} prefetch={false} className="text-[15px] leading-snug font-semibold hover:underline">
          {row.label}
        </Link>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-2">
          {row.isPaid ? row.meta : row.metaNoSize}
          {row.isPaid ? null : <Badge kind="free">{strings.free}</Badge>}
        </p>
      </div>
      {row.isPaid ? (
        <>
          {row.price ? <Badge kind="paid">{row.price}</Badge> : null}
          <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
        </>
      ) : (
        <DownloadButton id={row.id} href={row.downloadHref} label={row.label} size={row.size} strings={strings} />
      )}
    </li>
  );
}

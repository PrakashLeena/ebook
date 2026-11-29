import { Download, FileText } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import type { RowView } from "@/lib/i18n/rowLabel";

import { PaidAction, type PaidActionStrings } from "./Entitlements";

export type RowStrings = PaidActionStrings & { free: string };

/**
 * One paper: name + size, Free/price badge, and Download (free) or Buy → Download (paid, owned).
 * Download goes through /api/download/:id — never a direct file URL — so it is counted and
 * rate-limited; it works without JS and hands off to the phone's download manager.
 */
export function ResourceRow({ row, lang, strings }: { row: RowView; lang: string; strings: RowStrings }) {
  return (
    <li className="flex min-h-[60px] items-center gap-2.5 rounded-xl border border-line bg-card px-3 py-2.5">
      <FileText aria-hidden size={18} className="shrink-0 text-ink-2" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug font-semibold">{row.label}</p>
        <p className="text-xs text-ink-2">{row.meta}</p>
      </div>
      {row.isPaid ? (
        <>
          {row.price ? <Badge kind="paid">{row.price}</Badge> : null}
          <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
        </>
      ) : (
        <>
          <Badge kind="free">{strings.free}</Badge>
          <a
            href={`/api/download/${row.id}`}
            rel="nofollow"
            aria-label={`${strings.download}: ${row.label}`}
            className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-ink text-white transition-transform duration-150 active:scale-[0.96]"
          >
            <Download aria-hidden size={18} />
          </a>
        </>
      )}
    </li>
  );
}

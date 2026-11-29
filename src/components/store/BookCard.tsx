import { BookOpenText, Download } from "lucide-react";
import Image from "next/image";

import { Badge } from "@/components/ui/Badge";
import { publicEnv } from "@/lib/env.public";
import type { RowView } from "@/lib/i18n/rowLabel";

import { PaidAction } from "@/components/resources/Entitlements";
import type { RowStrings } from "@/components/resources/ResourceRow";

/** Book / notes card: cover, title, pages, price + Buy (or free Download). */
export function BookCard({ row, lang, strings }: { row: RowView; lang: string; strings: RowStrings }) {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  const cover = row.coverKey && base ? `${base.replace(/\/$/, "")}/${row.coverKey}` : undefined;

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
      <div className="relative aspect-[3/4] bg-al-tint">
        {cover ? (
          <Image src={cover} alt="" fill sizes="(min-width: 640px) 200px, 45vw" className="object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-ink-2">
            <BookOpenText aria-hidden size={36} />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-2.5">
        <p className="text-sm leading-snug font-semibold">{row.label}</p>
        <p className="text-xs text-ink-2">{row.meta}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
          {row.isPaid ? (
            <>
              {row.price ? <Badge kind="paid">{row.price}</Badge> : <span />}
              <PaidAction id={row.id} label={row.label} lang={lang} strings={strings} />
            </>
          ) : (
            <>
              <Badge kind="free">{strings.free}</Badge>
              <a
                href={`/api/download/${row.id}`}
                rel="nofollow"
                aria-label={`${strings.download}: ${row.label}`}
                className="grid size-11 place-items-center rounded-[10px] bg-ink text-white"
              >
                <Download aria-hidden size={18} />
              </a>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

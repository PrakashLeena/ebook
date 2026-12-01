import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

export type Crumb = { label: string; href: string };

/**
 * 28px single line: Home › A/L › Bio / Maths › Physics (last item = current page).
 * `lastIsPage={false}`: the trail ends at the parent list (resource pages), so every item links.
 */
export function Breadcrumbs({ lang, items, lastIsPage = true }: { lang: Lang; items: Crumb[]; lastIsPage?: boolean }) {
  return (
    <nav aria-label={t(lang, "breadcrumb")} className="h-7 shrink-0 overflow-hidden px-3.5 py-1 text-xs text-ink-2">
      <ol className="flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap">
        {items.map((item, i) => {
          const last = lastIsPage && i === items.length - 1;
          return (
            <li key={item.href} className={`flex min-w-0 items-center gap-1 ${last || i === items.length - 1 ? "truncate" : "shrink-0"}`}>
              {i > 0 ? <span aria-hidden>›</span> : null}
              {last ? (
                <span aria-current="page" className="truncate font-semibold text-ink">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="hover:underline">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

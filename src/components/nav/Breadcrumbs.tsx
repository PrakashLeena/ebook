import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

export type Crumb = { label: string; href: string };

/**
 * 28px single line: Home › A/L › Bio / Maths › Physics (last item = current page), aligned to the
 * content container (`wide` = the 1536px catalog container, else the 768px reading column).
 * Never wraps: middle items truncate first (ellipsis), then the last; "Home" never shrinks.
 * `lastIsPage={false}`: the trail ends at the parent list (resource pages), so every item links.
 */
export function Breadcrumbs({
  lang,
  items,
  lastIsPage = true,
  wide = true,
}: {
  lang: Lang;
  items: Crumb[];
  lastIsPage?: boolean;
  wide?: boolean;
}) {
  return (
    <nav
      aria-label={t(lang, "breadcrumb")}
      className={`mx-auto h-7 w-full shrink-0 overflow-hidden px-4 py-1 text-xs text-ink-2 ${wide ? "max-w-[1536px] lg:px-8" : "max-w-3xl"}`}
    >
      <ol className="flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          const current = lastIsPage && isLast;
          // Home: fixed · middle: shrink first · last: shrinks only after the middle ones. Labels keep
          // ≥ 1.25em (one letter + "…"), a floor below any real label, so short items leave no gap.
          const shrink = i === 0 ? "shrink-0" : isLast ? "min-w-0 shrink" : "min-w-0 shrink-[4]";
          return (
            <li key={item.href} className={`flex items-center gap-1 ${shrink}`}>
              {i > 0 ? <span aria-hidden className="shrink-0">›</span> : null}
              {current ? (
                <span aria-current="page" title={item.label} className="min-w-[1.25em] truncate font-semibold text-ink">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} rel={item.href.endsWith("/elaborations") ? "nofollow" : undefined} title={item.label} className="min-w-[1.25em] truncate hover:underline">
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

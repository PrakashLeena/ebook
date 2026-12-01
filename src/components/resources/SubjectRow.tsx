import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { DEFAULT_SUBJECT_ICON, SUBJECT_ICON } from "@/components/ui/icons";

/** Subject card: icon tile, title, paper facts, latest year links, and a navy top stripe. */
export function SubjectRow({
  href,
  slug,
  name,
  count,
  paperLinks = [],
  paperLinksLabel,
}: {
  href: string;
  slug: string;
  name: string;
  count?: string;
  paperLinks?: { year: number; href: string }[];
  paperLinksLabel?: string;
}) {
  const Icon = SUBJECT_ICON[slug] ?? DEFAULT_SUBJECT_ICON;
  return (
    <li className="card subject-card flex min-w-0 flex-col gap-2.5 rounded-xl p-3">
      <Link href={href} className="flex min-w-0 items-center gap-2.5 font-bold hover:underline">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-al-tint text-ink">
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] leading-snug">{name}</span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-2" />
      </Link>
      {count ? <p className="text-xs text-ink-2">{count}</p> : null}
      {paperLinks.length > 0 ? (
        <nav aria-label={paperLinksLabel} className="mt-auto flex flex-wrap gap-1.5">
          {paperLinks.map(({ year, href: paperHref }) => (
            <Link
              key={year}
              href={paperHref}
              className="rounded-full border border-line bg-paper px-2 py-1 text-xs font-semibold text-ink hover:border-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {year}
            </Link>
          ))}
        </nav>
      ) : null}
    </li>
  );
}

export function SubjectList({ children }: { children: React.ReactNode }) {
  return <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 lg:gap-4">{children}</ul>;
}

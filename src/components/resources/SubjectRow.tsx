import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { DEFAULT_SUBJECT_ICON, SUBJECT_ICON } from "@/components/ui/icons";

/** Full-width subject row: icon · name · paper count · chevron. */
export function SubjectRow({ href, slug, name, count }: { href: string; slug: string; name: string; count?: string }) {
  const Icon = SUBJECT_ICON[slug] ?? DEFAULT_SUBJECT_ICON;
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-[60px] items-center gap-3 rounded-xl border border-line bg-card p-3 transition-transform duration-150 active:scale-[0.99]"
      >
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-al-tint text-ink">
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-bold">{name}</span>
          {count ? <span className="block text-xs text-ink-2">{count}</span> : null}
        </span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-2" />
      </Link>
    </li>
  );
}

export function SubjectList({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-col gap-2">{children}</ul>;
}

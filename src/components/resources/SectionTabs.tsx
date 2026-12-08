import { BookOpenCheck, FileText } from "lucide-react";
import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

export type SubjectSection = "papers" | "elaborations";

/**
 * The two top-level sections of every subject page (docs/14 R1): Past Papers | Elaborations.
 * Always both, even when a section is empty. Plain links — each section is its own URL.
 */
export function SectionTabs({ lang, active, papersHref, elaborationsHref }: { lang: Lang; active: SubjectSection; papersHref: string; elaborationsHref: string }) {
  const tabs = [
    { key: "papers" as const, href: papersHref, label: t(lang, "sectionPastPapers"), Icon: FileText },
    { key: "elaborations" as const, href: elaborationsHref, label: t(lang, "sectionElaborations"), Icon: BookOpenCheck },
  ];
  return (
    <nav aria-label={t(lang, "subjectSections")} className="section-tabs mb-2 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1">
      {tabs.map(({ key, href, label, Icon }) => {
        const on = key === active;
        return (
          <Link
            key={key}
            href={href}
            // docs/16 F3: prefetch (the static shell / loading skeleton of a dynamic route) so the tab opens at once.
            prefetch={on ? false : null}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] leading-tight sm:text-[15px] font-bold transition-colors duration-150 ${
              on ? "btn-primary" : "text-ink-2 hover:bg-paper hover:text-ink"
            }`}
          >
            <Icon aria-hidden size={18} className="shrink-0" />
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

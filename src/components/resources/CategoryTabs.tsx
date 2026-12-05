import Link from "next/link";

import { ScrollRow } from "@/components/ui/ScrollRow";

export type TabLink = { slug: string; label: string; href: string };

/**
 * Category tabs are links (each tab is its own indexable URL). Horizontally scrollable pills,
 * all visible — no "more" menu. Active tab comes from the path.
 */
export function CategoryTabs({ tabs, activeSlug, label }: { tabs: TabLink[]; activeSlug: string; label: string }) {
  return (
    <ScrollRow as="nav" activeKey={activeSlug} aria-label={label} className="-mx-4 mb-1.5 flex gap-2 border-b border-line px-4 pb-2.5">
      {tabs.map((tab) => {
        const active = tab.slug === activeSlug;
        return (
          <Link
            key={tab.slug}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            // The active pill carries a view-transition name, so on navigation the browser slides it
            // from the old tab to the new one (React <ViewTransition>, CSS only — no JS library).
            style={active ? { viewTransitionName: "category-tab-active" } : undefined}
            className={`flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
              active ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:border-ink/30 hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </ScrollRow>
  );
}

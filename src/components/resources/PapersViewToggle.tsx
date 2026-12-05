"use client";

import { LayoutGrid, List } from "lucide-react";
import { useSyncExternalStore } from "react";

/** localStorage key + <html data-papers-view> attribute (set before paint by the layout script). */
export const PAPERS_VIEW_KEY = "slb_papers_view";

type View = "grid" | "list";

const ATTR = "data-papers-view";
const readView = (): View => (document.documentElement.getAttribute(ATTR) === "list" ? "list" : "grid");
const subscribe = (onChange: () => void) => {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: [ATTR] });
  return () => mo.disconnect();
};
function setView(v: View) {
  document.documentElement.setAttribute(ATTR, v);
  try {
    localStorage.setItem(PAPERS_VIEW_KEY, v);
  } catch {
    /* private mode */
  }
}

/**
 * Grid ⇄ compact rows for Past Papers (docs/14 R5.1), remembered in localStorage. The view is an
 * attribute on <html>, so CSS switches every list on the page at once and server HTML stays the same.
 */
export function PapersViewToggle({ labels }: { labels: { grid: string; list: string; view: string } }) {
  const view = useSyncExternalStore(subscribe, readView, () => "grid" as View);
  const pick = setView;
  const opts = [
    { v: "grid" as const, label: labels.grid, Icon: LayoutGrid },
    { v: "list" as const, label: labels.list, Icon: List },
  ];
  return (
    <div role="group" aria-label={labels.view} className="flex shrink-0 gap-0.5 rounded-full border border-line bg-card p-0.5">
      {opts.map(({ v, label, Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          aria-label={label}
          title={label}
          onClick={() => pick(v)}
          className={`grid size-9 place-items-center rounded-full transition-colors duration-150 ${view === v ? "bg-ink text-white" : "text-ink-2 hover:text-ink"}`}
        >
          <Icon aria-hidden size={16} />
        </button>
      ))}
    </div>
  );
}

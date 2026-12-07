"use client";

import { NotebookPen, PlayCircle } from "lucide-react";
import { type ReactNode, useState } from "react";

type ElabType = "notes" | "video";

type Props = {
  initial: ElabType;
  labels: { notes: string; video: string; nav: string };
  /** Real URLs of each tab (work without JS, open in a new tab, shareable). */
  hrefs: { notes: string; video: string };
  /** Right side of the tab row (medium · count). */
  aside: ReactNode;
  /** Both panels are rendered on the server; only one is shown. */
  notes: ReactNode;
  video: ReactNode;
};

/**
 * Notes | Video switch of the Elaborations section (docs/16 F3): both lists arrive with the page
 * and the switch is instant — no server round trip. The URL follows with history.replaceState so
 * the address bar, reload and shared links still land on the right tab.
 */
export function ElabTypeSwitch({ initial, labels, hrefs, aside, notes, video }: Props) {
  const [type, setType] = useState<ElabType>(initial);
  const tabs = [
    { key: "notes" as const, label: labels.notes, Icon: NotebookPen },
    { key: "video" as const, label: labels.video, Icon: PlayCircle },
  ];
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label={labels.nav} className="flex gap-1.5">
          {tabs.map(({ key, label, Icon }) => {
            const on = key === type;
            return (
              <a
                key={key}
                href={hrefs[key]}
                aria-current={on ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  if (key === type) return;
                  setType(key);
                  try {
                    window.history.replaceState(window.history.state, "", hrefs[key]);
                  } catch {
                    // some in-app browsers refuse replaceState — the tab still switches
                  }
                }}
                className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-[color,background-color,transform] duration-150 active:scale-[.98] motion-reduce:transition-none ${
                  on ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"
                }`}
              >
                <Icon aria-hidden size={16} />
                {label}
              </a>
            );
          })}
        </nav>
        {aside}
      </div>
      <div hidden={type !== "notes"}>{notes}</div>
      <div hidden={type !== "video"}>{video}</div>
    </>
  );
}

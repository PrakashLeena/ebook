"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useState } from "react";

/**
 * Admin preview of an elaboration frame (drafts too): PC or Mobile page, the phone one in a
 * 390px-wide box. Same sandbox as the student viewer (allow-scripts, no allow-same-origin).
 */
export function ElabPreview({ id, title, hasMobile }: { id: string; title: string; hasMobile: boolean }) {
  const [view, setView] = useState<"pc" | "mobile">("pc");
  const tab = (v: "pc" | "mobile", label: string, Icon: typeof Monitor) => (
    <button
      type="button"
      aria-pressed={view === v}
      onClick={() => setView(v)}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold ${view === v ? "bg-ink text-white" : "border border-line bg-card text-ink"}`}
    >
      <Icon aria-hidden size={16} />
      {label}
    </button>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {tab("pc", "PC", Monitor)}
        {tab("mobile", hasMobile ? "Mobile page" : "Phone width", Smartphone)}
        {!hasMobile && view === "mobile" ? <span className="text-xs text-ink-2">No mobile page — phones get the main HTML.</span> : null}
      </div>
      <div className={`mx-auto w-full overflow-hidden rounded-xl border border-line bg-white ${view === "mobile" ? "max-w-[390px]" : ""}`}>
        <iframe
          key={view}
          src={`/api/elaborations/${id}/frame?view=${view}`}
          title={title}
          sandbox="allow-scripts"
          allow="fullscreen; autoplay"
          referrerPolicy="no-referrer"
          className={`w-full border-0 ${view === "mobile" ? "h-[780px]" : "h-[75dvh]"}`}
        />
      </div>
    </div>
  );
}

"use client";

import { Check, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/ui/Spinner";

type State = "idle" | "loading" | "done";

/**
 * One-tap free download: icon + size. A plain link (works without JS and hands off to the phone's
 * download manager); JS only adds feedback — spinner, then ✓ for 1.5 s (docs/09 §A1).
 * docs/19 T5: `href` is the CDN file itself when it is stored as an attachment — no server hop; the
 * download is counted with a fire-and-forget beacon. Otherwise /api/download/:id (counts + 302).
 */
export function DownloadButton({
  id,
  href,
  label,
  size,
  strings,
  text,
  large = false,
}: {
  id: string;
  /** Direct CDN URL (docs/19 T5); default /api/download/:id. */
  href?: string;
  label: string;
  size: string;
  strings: { download: string; downloadStarted: string };
  /** Visible text instead of the size, e.g. "Download PDF — Free · 1.2 MB · 6 pages". */
  text?: string;
  /** Full-width primary button (resource pages). */
  large?: boolean;
}) {
  const [state, setState] = useState<State>("idle");
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const direct = Boolean(href && !href.startsWith("/api/download/"));
  const onClick = () => {
    if (direct) countDownload(id);
    timers.current.forEach((t) => window.clearTimeout(t));
    setState("loading");
    timers.current = [
      window.setTimeout(() => setState("done"), 900),
      window.setTimeout(() => setState("idle"), 900 + 1500),
    ];
  };

  return (
    <a
      href={direct ? href : `/api/download/${id}`}
      rel="nofollow"
      data-download
      onClick={onClick}
      aria-label={`${strings.download}: ${label} (${size})`}
      className={
        large
          ? "btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[15px] font-bold"
          : "btn-primary flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-xs font-bold tabular-nums"
      }
    >
      {state === "loading" ? (
        <Spinner size={large ? 20 : 16} />
      ) : state === "done" ? (
        <Check aria-hidden size={large ? 20 : 16} strokeWidth={3} />
      ) : (
        <Download aria-hidden size={large ? 20 : 16} />
      )}
      <span className="min-w-0 truncate">{text ?? size}</span>
      <span className="sr-only" aria-live="polite">
        {state === "done" ? strings.downloadStarted : ""}
      </span>
    </a>
  );
}

/** Fire-and-forget download count (never blocks or delays the download). */
export function countDownload(id: string) {
  try {
    const body = new Blob([JSON.stringify({ id })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/download-count", body)) {
      void fetch("/api/download-count", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => undefined);
    }
  } catch {
    // counting is best effort
  }
}

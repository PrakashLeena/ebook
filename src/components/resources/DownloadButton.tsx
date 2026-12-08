"use client";

import { Check, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/ui/Spinner";

type State = "idle" | "loading" | "done";

/**
 * One-tap free download: icon + size. A plain link to /api/download/:id (works without JS and
 * hands off to the phone's download manager); JS only adds feedback — spinner while the redirect
 * resolves, then ✓ for 1.5 s (docs/09 §A1).
 */
export function DownloadButton({
  id,
  label,
  size,
  strings,
  text,
  large = false,
}: {
  id: string;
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

  const onClick = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    setState("loading");
    timers.current = [
      window.setTimeout(() => setState("done"), 900),
      window.setTimeout(() => setState("idle"), 900 + 1500),
    ];
  };

  return (
    <a
      href={`/api/download/${id}`}
      rel="nofollow"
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

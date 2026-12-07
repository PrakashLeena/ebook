"use client";

import { ArrowLeft, Maximize } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

type Props = {
  id: string;
  /** UI language of the frame's error page (docs/16 F2). */
  lang: string;
  title: string;
  backHref: string;
  /** The protected frame (GET /api/elaborations/[id]/frame, docs/13 C3), without query. */
  frameSrc: string;
  /** Resume position (videos). */
  startSec?: number;
  /** A phone layout (mobile.html) exists: served below 768px (docs/15 P1.4). */
  hasMobile?: boolean;
  /** Store the video position (off for the admin preview). */
  trackPosition?: boolean;
  labels: { back: string; fullscreen: string };
  /** Save heart (server-decided state). */
  save: ReactNode;
};

/** How often the video position is stored at most (docs/14 R5.2 continue watching). */
const SAVE_EVERY_MS = 15_000;

/**
 * Viewer shell (docs/14 R5.2): top bar (back, title, Save, fullscreen) and the full-height frame.
 * The frame is sandboxed WITHOUT allow-same-origin, so it can never read our cookies or call our
 * APIs; a video frame reports its position with postMessage({ type: "elab:position", sec }).
 */
export function ElaborationViewer({ id, lang, title, backHref, frameSrc, startSec, hasMobile, trackPosition = true, labels, save }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  // The page (PC / mobile) is decided once in the browser from the viewport, then the frame is
  // pointed at it — no server render of the src, so the frame is requested a single time.
  useEffect(() => {
    const view = hasMobile && window.matchMedia("(max-width: 767.98px)").matches ? "mobile" : "pc";
    const q = new URLSearchParams({ view, lang });
    if (startSec) q.set("t", String(Math.floor(startSec)));
    if (frame.current) frame.current.src = `${frameSrc}?${q.toString()}`;
  }, [frameSrc, hasMobile, startSec, lang]);

  useEffect(() => {
    if (!trackPosition) return;
    let last = 0;
    let pending: number | null = null;
    const send = (sec: number) => {
      last = Date.now();
      void fetch(`/api/library/${id}/position`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sec }),
        keepalive: true,
      }).catch(() => undefined);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return; // only our frame (its origin is "null")
      const data = e.data as { type?: unknown; sec?: unknown } | null;
      if (data?.type !== "elab:position" || typeof data.sec !== "number" || !Number.isFinite(data.sec)) return;
      const sec = Math.max(0, Math.min(24 * 3600, Math.floor(data.sec)));
      if (Date.now() - last >= SAVE_EVERY_MS) send(sec);
      else {
        if (pending) window.clearTimeout(pending);
        pending = window.setTimeout(() => send(sec), SAVE_EVERY_MS - (Date.now() - last));
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      if (pending) window.clearTimeout(pending);
    };
  }, [id, trackPosition]);

  return (
    // docs/17: on phones the viewer fills the screen below the sticky site header (h-14), so the
    // 9:16 stage isn't letter-boxed into a short box; ≥ 1024px keeps the boxed layout.
    <div ref={box} className="elab-viewer flex h-[calc(100dvh-3.5rem)] scroll-mt-14 flex-col overflow-hidden rounded-2xl border border-line bg-card lg:h-auto lg:min-h-[70dvh]">
      <div className="flex min-h-12 items-center gap-2 border-b border-line px-2">
        <a href={backHref} aria-label={labels.back} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-paper">
          <ArrowLeft aria-hidden size={19} />
        </a>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-bold" title={title}>
          {title}
        </h1>
        {save}
        <button
          type="button"
          aria-label={labels.fullscreen}
          title={labels.fullscreen}
          onClick={() => void box.current?.requestFullscreen?.().catch(() => undefined)}
          className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-paper"
        >
          <Maximize aria-hidden size={18} />
        </button>
      </div>
      <iframe
        ref={frame}
        title={title}
        // allow-top-navigation-by-user-activation: only the error page's "Sign in again" / "Buy"
        // link (a user click) may leave; content pages keep `sandbox allow-scripts` in their own CSP.
        sandbox="allow-scripts allow-top-navigation-by-user-activation"
        allow="fullscreen; autoplay"
        referrerPolicy="no-referrer"
        className="min-h-0 w-full flex-1 border-0 bg-white lg:min-h-[60dvh]"
      />
    </div>
  );
}

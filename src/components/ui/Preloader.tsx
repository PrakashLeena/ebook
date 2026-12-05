"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/** Hide if the video stalls (or never starts playing) for this long. */
const STALL_MS = 600;

const subscribe = (onChange: () => void) => {
  window.addEventListener("slb-pl-done", onChange);
  return () => window.removeEventListener("slb-pl-done", onChange);
};
const isVideoRunning = () => {
  const html = document.documentElement;
  return html.classList.contains("pl-on") && html.dataset.pl === "video";
};

declare global {
  interface Window {
    /** Set by the inline <head> script (src/shared/preloader.ts) when the preloader runs. */
    __slbPl?: { hide: () => void; shownAt: number };
  }
}

/**
 * Video overlay of the session's first full page load (docs/12 §1.2). The inline <head> script
 * decides whether it runs (html.pl-on + data-pl="video"), shows the paper cover before hydration
 * and enforces the 3 s cap / tap / Esc; this only adds the video and hides early on ended, error
 * or a stall. Not in the no-JS HTML: it renders nothing on the server.
 */
export function Preloader({ skipLabel }: { skipLabel: string }) {
  // Running = the inline script marked this load for the video; it flips off with "slb-pl-done".
  const on = useSyncExternalStore(subscribe, isVideoRunning, () => false);
  const stall = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(stall.current), []);

  if (!on) return null;

  const hide = () => window.__slbPl?.hide();
  const watchStall = () => {
    window.clearTimeout(stall.current);
    stall.current = window.setTimeout(hide, STALL_MS);
  };
  const clearStall = () => window.clearTimeout(stall.current);

  return (
    <div aria-hidden className="preloader">
      <video
        muted
        autoPlay
        playsInline
        preload="auto"
        poster="/preloader/preloader-poster.webp"
        width={704}
        height={396}
        className="preloader__video"
        onEnded={hide}
        onError={hide}
        onStalled={watchStall}
        onWaiting={watchStall}
        onPlaying={clearStall}
        onTimeUpdate={clearStall}
      >
        <source src="/preloader/preloader.webm" type="video/webm" />
        <source src="/preloader/preloader.mp4" type="video/mp4" />
      </video>
      {/* Pointer-only (inside aria-hidden): any tap hides, Esc covers keyboards. */}
      <button type="button" tabIndex={-1} className="preloader__skip">
        {skipLabel}
      </button>
    </div>
  );
}

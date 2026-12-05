"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { SITE_NAME } from "@/shared/brand";

type ReaderLabels = {
  page: string;
  of: string;
  previous: string;
  next: string;
  pageUnavailable: string;
  pageLimitReached: string;
  progressSaveFailed: string;
  readerPaused: string;
  zoomIn: string;
  zoomOut: string;
  dark: string;
};

export function LibraryReader({
  resourceId,
  pageCount,
  initialPage,
  name,
  email,
  orderId,
  paidDate,
  labels,
}: {
  resourceId: string;
  pageCount: number;
  initialPage: number;
  name: string;
  email: string;
  orderId: string;
  paidDate: string;
  labels: ReaderLabels;
}) {
  const [page, setPage] = useState(initialPage);
  const [width, setWidth] = useState<800 | 1400>(800);
  const [zoom, setZoom] = useState(1);
  const [dark, setDark] = useState(false);
  const [error, setError] = useState("");
  const [obscured, setObscured] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blobs = useRef(new Map<string, Blob>());
  const requests = useRef(new Map<string, Promise<Blob>>());

  useEffect(() => {
    const updateWidth = () => setWidth(window.innerWidth >= 900 || window.devicePixelRatio > 1.5 ? 1400 : 800);
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const fetchPage = useCallback(async (number: number, imageWidth: 800 | 1400) => {
    const key = `${number}:${imageWidth}`;
    const cached = blobs.current.get(key);
    if (cached) return cached;
    const pending = requests.current.get(key);
    if (pending) return pending;
    const promise = fetch(`/api/library/${resourceId}/pages/${number}?w=${imageWidth}`, {
      cache: "no-store",
      credentials: "same-origin",
    }).then(async (response) => {
      if (!response.ok) throw new Error(response.status === 429 ? labels.pageLimitReached : labels.pageUnavailable);
      const blob = await response.blob();
      blobs.current.set(key, blob);
      return blob;
    }).finally(() => requests.current.delete(key));
    requests.current.set(key, promise);
    return promise;
  }, [labels.pageLimitReached, labels.pageUnavailable, resourceId]);

  const render = useCallback(async (number: number, imageWidth: 800 | 1400) => {
    try {
      const blob = await fetchPage(number, imageWidth);
      setError("");
      const bitmap = await createImageBitmap(blob);
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) throw new Error(labels.pageUnavailable);
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      context.drawImage(bitmap, 0, 0);
      bitmap.close();

      const mark = `${name} · ${email} · ${orderId} · ${paidDate} · ${SITE_NAME}`;
      const fontSize = Math.max(18, Math.round(canvas.width / 38));
      context.save();
      context.globalAlpha = 0.1;
      context.fillStyle = "#26344f";
      context.font = `600 ${fontSize}px system-ui, sans-serif`;
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate(-Math.PI / 6);
      const stepX = Math.max(330, Math.round(canvas.width * 0.62));
      const stepY = Math.max(150, Math.round(canvas.height * 0.2));
      for (let y = -canvas.height; y <= canvas.height; y += stepY) {
        for (let x = -canvas.width; x <= canvas.width; x += stepX) context.fillText(mark, x, y);
      }
      context.restore();
      context.save();
      context.globalAlpha = 0.35;
      context.fillStyle = "#1b2a4a";
      context.fillRect(canvas.width - Math.round(canvas.width * 0.46), canvas.height - fontSize * 2.4, Math.round(canvas.width * 0.44), fontSize * 1.8);
      context.fillStyle = "#fff";
      context.font = `700 ${Math.max(14, Math.round(fontSize * 0.55))}px system-ui, sans-serif`;
      context.textAlign = "right";
      context.fillText(orderId, canvas.width - fontSize, canvas.height - fontSize * 1.35);
      context.fillText(email, canvas.width - fontSize, canvas.height - fontSize * 0.55);
      context.restore();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : labels.pageUnavailable);
    }
  }, [email, fetchPage, labels.pageUnavailable, name, orderId, paidDate]);

  useEffect(() => {
    let active = true;
    const progressController = new AbortController();
    const renderFrame = window.requestAnimationFrame(() => void render(page, width));
    for (let next = page + 1; next <= Math.min(pageCount, page + 2); next += 1) {
      void fetchPage(next, width).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : labels.pageUnavailable);
      });
    }
    void fetch(`/api/library/${resourceId}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page }),
      signal: progressController.signal,
    }).then((response) => {
      if (!response.ok && active) setError(labels.progressSaveFailed);
    }).catch((reason: unknown) => {
      if (active && !(reason instanceof Error && reason.name === "AbortError")) setError(labels.progressSaveFailed);
    });
    return () => {
      active = false;
      progressController.abort();
      window.cancelAnimationFrame(renderFrame);
    };
  }, [fetchPage, labels.pageUnavailable, labels.progressSaveFailed, page, pageCount, render, resourceId, width]);

  useEffect(() => {
    const updateVisibility = () => setObscured(document.visibilityState !== "visible");
    const onBlur = () => setObscured(true);
    const onFocus = () => updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    const preventShortcuts = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ["s", "p", "c", "a"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", preventShortcuts, true);
    return () => window.removeEventListener("keydown", preventShortcuts, true);
  }, []);

  return (
    <section
      className={`paid-reader relative rounded-xl p-3 ${dark ? "bg-slate-950 text-white" : "bg-paper text-ink"}`}
      onContextMenu={(event) => event.preventDefault()}
      style={{ userSelect: "none", WebkitUserSelect: "none" }}
    >
      <div aria-hidden={obscured} className={obscured ? "blur-xl" : ""} inert={obscured}>
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button type="button" aria-label={labels.previous} disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="min-h-10 rounded-lg border border-line px-3 disabled:opacity-40">‹</button>
              <label className="flex items-center gap-2 text-sm">
                {labels.page}
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={page}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (Number.isInteger(next) && next >= 1 && next <= pageCount) setPage(next);
                  }}
                  className="w-16 rounded border border-line bg-card px-2 py-1 text-center text-ink"
                />
                {labels.of} {pageCount}
              </label>
              <button type="button" aria-label={labels.next} disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="min-h-10 rounded-lg border border-line px-3 disabled:opacity-40">›</button>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={labels.zoomOut} onClick={() => setZoom((value) => Math.max(0.6, value - 0.15))} className="min-h-10 rounded-lg border border-line px-3">−</button>
              <button type="button" aria-label={labels.zoomIn} onClick={() => setZoom((value) => Math.min(2.5, value + 0.15))} className="min-h-10 rounded-lg border border-line px-3">+</button>
              <button type="button" aria-pressed={dark} onClick={() => setDark((value) => !value)} className="min-h-10 rounded-lg border border-line px-3 text-sm">{labels.dark}</button>
            </div>
          </div>
          {error ? <p role="alert" className="rounded-lg bg-margin/10 p-3 text-sm text-margin">{error}</p> : null}
          <div className="overflow-auto rounded-lg">
            <canvas
              ref={canvasRef}
              aria-label={`${labels.page} ${page} ${labels.of} ${pageCount}`}
              className="mx-auto block h-auto max-w-full shadow-lg"
              style={{ width: `${Math.min(100, 100 / zoom)}%`, transform: `scale(${zoom})`, transformOrigin: "top center" }}
            />
          </div>
        </div>
      </div>
      {obscured ? (
        <div role="status" className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-paper/95 p-6 text-center font-semibold text-ink">
          {labels.readerPaused}
        </div>
      ) : null}
    </section>
  );
}

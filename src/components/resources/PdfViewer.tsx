"use client";

import { Download, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { countDownload } from "./DownloadButton";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

export type PdfViewerStrings = {
  previewOf: string;
  pageOf: string; // "Page {n} of {total}"
  zoomIn: string;
  zoomOut: string;
  fitWidth: string;
  loading: string;
  failed: string;
  download: string;
};

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
};
type Viewport = { width: number; height: number };
type PdfPage = {
  getViewport: (o: { scale: number }) => Viewport;
  render: (o: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: Viewport }) => { promise: Promise<void>; cancel: () => void };
};

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3] as const;
/** Canvases this many viewport heights away are released (low-RAM phones, 50-page scans). */
const KEEP_MARGIN = "150% 0px";

/**
 * In-page PDF preview with pdf.js (docs/18 S3) — phone browsers can't show a PDF in an iframe.
 * pdf.js (legacy build: old Android browsers) and its worker are loaded only here, after the page
 * has painted; the worker comes from our own origin. The PDF is read straight from the CDN with
 * range requests. Pages render as they scroll into view and are released when far away; zoom
 * re-renders at the new width; pinch-zoom stays native. `poster` (the text cover) shows until
 * page 1 is drawn and stays if pdf.js fails — Download always works.
 */
export function PdfViewer({
  url,
  downloadHref,
  countId,
  title,
  sizeLabel,
  strings,
  poster,
}: {
  url: string;
  downloadHref: string;
  /** Set when downloadHref is a direct CDN link (docs/19 T5): count with a beacon on click. */
  countId?: string;
  title: string;
  sizeLabel: string;
  strings: PdfViewerStrings;
  poster: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [ratio, setRatio] = useState(1.414); // A4 until page 1 is known
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [current, setCurrent] = useState(1);
  const [width, setWidth] = useState(0);

  // Load pdf.js + the document once.
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => Promise<void>) | undefined;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
        }
        const task = pdfjs.getDocument({ url, disableAutoFetch: true, rangeChunkSize: 256 * 1024, withCredentials: false });
        destroy = () => task.destroy();
        const pdf = (await task.promise) as unknown as PdfDoc;
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setRatio(first.height / first.width);
        setDoc(pdf);
      } catch (err) {
        if (!cancelled) {
          console.warn("pdf preview failed", err instanceof Error ? err.message : err);
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
      void destroy?.();
    };
  }, [url]);

  // Track the available width (fit-width rendering, rotation, resize).
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const onFirstPaint = useCallback(() => setState("ready"), []);
  const pageWidth = Math.max(200, Math.floor((width - 16) * zoom));

  const step = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom) + dir;
    if (i >= 0 && i < ZOOMS.length) setZoom(ZOOMS[i]);
  };

  return (
    <section id="preview" aria-label={strings.previewOf.replace("{title}", title)} className="pdf-viewer scroll-mt-16 overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5 text-xs font-semibold text-ink-2">
        <span className="tabular-nums" aria-live="polite">
          {doc ? strings.pageOf.replace("{n}", String(current)).replace("{total}", String(doc.numPages)) : state === "error" ? "" : strings.loading}
        </span>
        <span className="ml-auto flex items-center gap-0.5">
          <ToolButton label={strings.zoomOut} disabled={!doc || zoom === ZOOMS[0]} onClick={() => step(-1)}>
            <ZoomOut aria-hidden size={18} />
          </ToolButton>
          <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <ToolButton label={strings.zoomIn} disabled={!doc || zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)}>
            <ZoomIn aria-hidden size={18} />
          </ToolButton>
          <ToolButton label={strings.fitWidth} disabled={!doc || zoom === 1} onClick={() => setZoom(1)}>
            <Maximize2 aria-hidden size={16} />
          </ToolButton>
        </span>
      </div>

      <div ref={scroller} className="pdf-viewer__scroll relative overflow-auto bg-[#e9e6df] p-2" data-state={state}>
        {state !== "ready" ? (
          <div className={`mx-auto w-full max-w-sm ${doc ? "absolute inset-x-0 top-2 z-10 px-2" : ""}`}>
            {poster}
            {state === "error" ? <p className="mt-2 text-center text-sm text-ink-2">{strings.failed}</p> : null}
          </div>
        ) : null}
        {doc && width > 0 ? (
          <div className="flex flex-col items-center gap-2" style={{ width: zoom > 1 ? pageWidth : undefined }}>
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPageCanvas
                key={i + 1}
                doc={doc}
                n={i + 1}
                width={pageWidth}
                ratio={ratio}
                root={scroller}
                onVisible={setCurrent}
                onPainted={i === 0 ? onFirstPaint : undefined}
                label={strings.pageOf.replace("{n}", String(i + 1)).replace("{total}", String(doc.numPages))}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Phones: Download stays in reach while scrolling through the preview. */}
      <div className="sticky bottom-0 z-20 border-t border-line bg-card/95 p-2 backdrop-blur sm:hidden">
        <a href={downloadHref} rel="nofollow" data-download onClick={countId ? () => countDownload(countId) : undefined} className="btn-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold">
          <Download aria-hidden size={18} />
          {strings.download} · {sizeLabel}
        </a>
      </div>
    </section>
  );
}

function ToolButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-lg text-ink hover:bg-line/50 disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function PdfPageCanvas({
  doc,
  n,
  width,
  ratio,
  root,
  onVisible,
  onPainted,
  label,
}: {
  doc: PdfDoc;
  n: number;
  width: number;
  ratio: number;
  root: React.RefObject<HTMLDivElement | null>;
  onVisible: (n: number) => void;
  onPainted?: () => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n === 1);
  const [height, setHeight] = useState(Math.round(width * ratio));

  // Near the viewport → render; far away → release the canvas memory.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: KEEP_MARGIN });
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && onVisible(n), { root: root.current, threshold: 0.5 });
    io.observe(el);
    seen.observe(el);
    return () => {
      io.disconnect();
      seen.disconnect();
    };
  }, [n, root, onVisible]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (!near) {
      c.width = 0;
      c.height = 0;
      return;
    }
    let task: { cancel: () => void } | undefined;
    let alive = true;
    (async () => {
      const page = await doc.getPage(n);
      if (!alive) return;
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (width / base.width) * dpr });
      const ctx = c.getContext("2d");
      if (!ctx) return;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      setHeight(Math.round(viewport.height / dpr));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      const r = page.render({ canvas: c, canvasContext: ctx, viewport });
      task = r;
      await r.promise;
      if (alive) onPainted?.();
    })().catch(() => undefined); // cancelled renders reject — expected
    return () => {
      alive = false;
      task?.cancel();
    };
  }, [doc, n, near, width, onPainted]);

  return (
    <div ref={box} className="bg-white shadow-sm" style={{ width, height }} data-page={n}>
      <canvas ref={canvas} role="img" aria-label={label} style={{ width, height, display: "block" }} />
    </div>
  );
}

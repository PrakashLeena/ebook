"use client";

import { ChevronLeft, ChevronRight, Download, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { countDownload } from "./DownloadButton";

export type PagePreviewStrings = {
  previewOf: string;
  pageOf: string; // "Page {n} of {total}"
  zoomIn: string;
  zoomOut: string;
  fitWidth: string;
  download: string;
  close: string;
  prev: string;
  next: string;
};

type PageImage = { src: string; src480: string; height: number };
const WIDTH = 1000;
const ZOOMS = [1, 1.5, 2, 3] as const;

/**
 * docs/19 T5.2 — instant preview from page images (WebP, 480/1000px) instead of pdf.js.
 * Page 1 loads at once (high priority, explicit width/height → no layout shift), the rest lazily
 * as they scroll in. Tap / click a page → full-screen view with zoom (pinch stays native on
 * phones), ← → between pages, Esc closes. Same shell as PdfViewer (toolbar + sticky Download).
 */
export function PagePreview({
  pages,
  title,
  downloadHref,
  resourceId,
  sizeLabel,
  strings,
}: {
  pages: PageImage[];
  title: string;
  downloadHref: string;
  resourceId: string;
  sizeLabel: string;
  strings: PagePreviewStrings;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [ready, setReady] = useState(false);
  const total = pages.length;
  const pageOf = (n: number) => strings.pageOf.replace("{n}", String(n)).replace("{total}", String(total));
  const direct = !downloadHref.startsWith("/api/download/");
  const zoomed = open != null ? pages[open - 1] : undefined;

  // Page counter: the page closest to the top of the scroller.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(Number((e.target as HTMLElement).dataset.page));
      },
      { root, rootMargin: "0px 0px -60% 0px" },
    );
    root.querySelectorAll("[data-page]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open != null && !d.open) d.showModal();
    if (open == null && d.open) d.close();
  }, [open]);

  const go = (dir: 1 | -1) => setOpen((n) => (n == null ? n : Math.min(total, Math.max(1, n + dir))));
  const step = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom) + dir;
    if (i >= 0 && i < ZOOMS.length) setZoom(ZOOMS[i]);
  };

  return (
    <section id="preview" aria-label={strings.previewOf.replace("{title}", title)} className="pdf-viewer scroll-mt-16 overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5 text-xs font-semibold text-ink-2">
        <span className="tabular-nums" aria-live="polite">
          {pageOf(current)}
        </span>
        <span className="ml-auto text-ink-2">{sizeLabel}</span>
      </div>

      <div ref={scroller} className="pdf-viewer__scroll relative overflow-auto bg-[#e9e6df] p-2" data-state={ready ? "ready" : "loading"}>
        <ol className="flex flex-col items-center gap-2">
          {pages.map((p, i) => (
            <li key={p.src} data-page={i + 1} className="w-full max-w-[1000px]">
              <button type="button" onClick={() => { setZoom(1); setOpen(i + 1); }} className="block w-full cursor-zoom-in bg-white shadow-sm" aria-label={pageOf(i + 1)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- CDN WebP with srcset; next/image adds nothing here */}
                <img
                  src={p.src}
                  srcSet={`${p.src480} 480w, ${p.src} 1000w`}
                  sizes="(max-width: 1040px) calc(100vw - 2rem), 1000px"
                  width={WIDTH}
                  height={p.height}
                  alt={pageOf(i + 1)}
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding={i === 0 ? "sync" : "async"}
                  onLoad={i === 0 ? () => setReady(true) : undefined}
                  ref={i === 0 ? (img) => void (img?.complete && img.naturalWidth > 0 && setReady(true)) : undefined}
                  className="block h-auto w-full"
                />
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* Phones: Download stays in reach while scrolling through the preview. */}
      <div className="sticky bottom-0 z-20 border-t border-line bg-card/95 p-2 backdrop-blur sm:hidden">
        <a
          href={downloadHref}
          rel="nofollow"
          data-download
          onClick={direct ? () => countDownload(resourceId) : undefined}
          className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold"
        >
          <Download aria-hidden size={18} />
          {strings.download} · {sizeLabel}
        </a>
      </div>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
        aria-label={open ? pageOf(open) : strings.previewOf.replace("{title}", title)}
        className="page-zoom m-0 h-dvh max-h-none w-screen max-w-none bg-[#1f1d1a] p-0 text-white backdrop:bg-black/80"
      >
        {open != null && zoomed ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-1 px-2 py-1.5 text-sm font-semibold">
              <span className="tabular-nums">{pageOf(open)}</span>
              <span className="ml-auto flex items-center gap-0.5">
                <ZoomBtn label={strings.prev} disabled={open <= 1} onClick={() => go(-1)}>
                  <ChevronLeft aria-hidden size={20} />
                </ZoomBtn>
                <ZoomBtn label={strings.next} disabled={open >= total} onClick={() => go(1)}>
                  <ChevronRight aria-hidden size={20} />
                </ZoomBtn>
                <ZoomBtn label={strings.zoomOut} disabled={zoom === ZOOMS[0]} onClick={() => step(-1)}>
                  <ZoomOut aria-hidden size={18} />
                </ZoomBtn>
                <ZoomBtn label={strings.zoomIn} disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)}>
                  <ZoomIn aria-hidden size={18} />
                </ZoomBtn>
                <ZoomBtn label={strings.fitWidth} disabled={zoom === 1} onClick={() => setZoom(1)}>
                  <Maximize2 aria-hidden size={16} />
                </ZoomBtn>
                <ZoomBtn label={strings.close} onClick={() => setOpen(null)}>
                  <X aria-hidden size={20} />
                </ZoomBtn>
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto [touch-action:pan-x_pan-y_pinch-zoom]">
              {/* eslint-disable-next-line @next/next/no-img-element -- full-size page image from the CDN */}
              <img
                src={zoomed.src}
                width={WIDTH}
                height={zoomed.height}
                alt={pageOf(open)}
                className="mx-auto block h-auto max-w-none bg-white"
                style={{ width: `min(${zoom * 100}%, ${zoom * WIDTH * 1.6}px)` }}
              />
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}

function ZoomBtn({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-10 place-items-center rounded-lg hover:bg-white/10 disabled:opacity-35">
      {children}
    </button>
  );
}

"use client";

import { adminApi } from "./adminApi";

type PresignResponse = { url: string; key: string };
type RenderablePage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<unknown> };
  cleanup: () => void;
};

function putWebp(url: string, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "image/webp");
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Page upload failed (HTTP ${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Page upload failed — check R2 CORS and your connection."));
    xhr.send(blob);
  });
}

async function renderPageBlob(page: RenderablePage, width: number): Promise<Blob> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas is unavailable.");
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob || blob.type !== "image/webp") throw new Error("This browser could not render a WebP page.");
  return blob;
}

/** Render and upload all paid page variants with at most four concurrent uploads. */
export async function uploadPaidPages(
  file: File,
  resourceId: string,
  onProgress: (completed: number, total: number) => void,
): Promise<number> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await loadingTask.promise;
  const total = pdf.numPages * 2;
  let completed = 0;
  onProgress(0, total);
  let nextPage = 1;
  const workers = Array.from({ length: Math.min(4, total) }, async () => {
    while (true) {
      const task = nextPage;
      nextPage += 1;
      if (task > total) return;
      const pageNumber = Math.ceil(task / 2);
      const width: 800 | 1400 = task % 2 === 1 ? 800 : 1400;
      const page = await pdf.getPage(pageNumber);
      const blob = await renderPageBlob(page as unknown as RenderablePage, width);
      page.cleanup();
      const presigned = await adminApi<PresignResponse>("POST", `/api/admin/resources/${resourceId}/pages`, {
        action: "presign",
        page: pageNumber,
        width,
        size: blob.size,
      });
      if (!presigned.ok) throw new Error(presigned.error);
      await putWebp(presigned.data.url, blob);
      completed += 1;
      onProgress(completed, total);
    }
  });
  await Promise.all(workers);
  await loadingTask.destroy();
  return pdf.numPages;
}

export async function finalizePaidPages(resourceId: string, pageCount: number): Promise<void> {
  const response = await adminApi<{ pagesReady: boolean }>("POST", `/api/admin/resources/${resourceId}/pages`, {
    action: "finalize",
    pageCount,
  });
  if (!response.ok) throw new Error(response.error);
}

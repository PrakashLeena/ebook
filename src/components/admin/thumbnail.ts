"use client";

import { adminApi } from "./adminApi";

/** Target width of the page-1 preview (docs/09 §B4: ~600px WebP, 30–60 KB). */
const THUMB_WIDTH = 600;

export type RenderedThumb = { blob: Blob; width: number; height: number };

/**
 * Render page 1 of a PDF to a WebP in the admin's browser with pdf.js. pdf.js is imported
 * dynamically, so it is only downloaded by the admin pages that call this — never by public pages.
 */
export async function renderPdfThumbnail(file: Blob): Promise<RenderedThumb> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.fillStyle = "#ffffff"; // PDFs without a page background render transparent
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.72));
    if (!blob || blob.type !== "image/webp") throw new Error("This browser cannot encode WebP");
    return { blob, width: canvas.width, height: canvas.height };
  } finally {
    await task.destroy();
  }
}

async function sha256Blob(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Render → presigned PUT to uploads/tmp/ → POST /api/admin/resources/{id}/thumbnail, which
 * verifies the WebP and moves it to the public bucket. Returns an error message, or null.
 * A failed thumbnail never blocks the upload itself: the page falls back to the level image.
 */
export async function uploadThumbnail(resourceId: string, pdf: Blob): Promise<string | null> {
  try {
    const { blob, width, height } = await renderPdfThumbnail(pdf);
    const sha256 = await sha256Blob(blob);
    const presign = await adminApi<{ url: string; key: string }>("POST", "/api/admin/upload-url", {
      fileName: "thumbnail.webp",
      size: blob.size,
      mime: "image/webp",
      sha256,
    });
    if (!presign.ok) return presign.error;
    const put = await fetch(presign.data.url, { method: "PUT", headers: { "Content-Type": "image/webp" }, body: blob });
    if (!put.ok) return `Thumbnail upload failed (HTTP ${put.status})`;
    const res = await adminApi("POST", `/api/admin/resources/${resourceId}/thumbnail`, {
      upload: { tmpKey: presign.data.key, size: blob.size, sha256 },
      width,
      height,
    });
    return res.ok ? null : res.error;
  } catch (err) {
    return err instanceof Error ? err.message : "Thumbnail failed";
  }
}

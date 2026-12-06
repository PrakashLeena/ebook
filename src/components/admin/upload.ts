"use client";

import { adminApi } from "./adminApi";

export type UploadRef = { tmpKey: string; size: number; sha256: string };

/** SHA-256 of a file in the browser (Web Crypto) — used for duplicate warnings and integrity. */
export async function sha256File(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Resources already using this exact file in this medium. */
export async function findDuplicates(sha256: string, medium: string) {
  const res = await adminApi<{ duplicates: { id: string; title: string; status: string }[] }>(
    "GET",
    `/api/admin/resources/duplicates?sha256=${sha256}&medium=${medium}`,
  );
  return res.ok ? res.data.duplicates : [];
}

/**
 * Presigned PUT straight to R2 (uploads/tmp/ in the private bucket) with progress.
 * XHR instead of fetch: fetch has no upload progress events.
 */
export async function uploadPdf(file: File, sha256: string, onProgress: (fraction: number) => void): Promise<UploadRef> {
  const presign = await adminApi<{ url: string; key: string }>("POST", "/api/admin/upload-url", {
    fileName: file.name.slice(0, 200),
    size: file.size,
    mime: "application/pdf",
    sha256,
  });
  if (!presign.ok) throw new Error(presign.error);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presign.data.url);
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (HTTP ${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed — check R2 CORS (docs/r2-setup.md) and your connection"));
    xhr.send(file);
  });
  onProgress(1);
  return { tmpKey: presign.data.key, size: file.size, sha256 };
}

export const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

// ── Any admin upload (elaboration HTML / audio): progress, MB/s, cancel ─────────────────────

export type UploadMimeType = "text/html" | "audio/mp4" | "audio/mpeg" | "audio/aac" | "audio/ogg";
export type UploadProgress = { loaded: number; total: number; bytesPerSec: number };

/** Canonical MIME for an elaboration file, from its extension (Windows reports .m4a as audio/x-m4a). */
export function elabMimeOf(name: string): UploadMimeType | null {
  const ext = name.toLowerCase().split(".").pop();
  return ext === "html" || ext === "htm"
    ? "text/html"
    : ext === "m4a" || ext === "mp4"
      ? "audio/mp4"
      : ext === "mp3"
        ? "audio/mpeg"
        : ext === "aac"
          ? "audio/aac"
          : ext === "ogg" || ext === "oga" || ext === "opus"
            ? "audio/ogg"
            : null;
}

/** Presigned PUT into uploads/tmp/ with progress and speed; `signal` cancels (rejects with AbortError). */
export async function uploadToTmp(
  file: File,
  mime: UploadMimeType,
  sha256: string,
  onProgress: (p: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<UploadRef> {
  const presign = await adminApi<{ url: string; key: string }>("POST", "/api/admin/upload-url", {
    fileName: file.name.slice(0, 200),
    size: file.size,
    mime,
    sha256,
  });
  if (!presign.ok) throw new Error(presign.error);
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");

  const started = performance.now();
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.open("PUT", presign.data.url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const secs = Math.max(0.001, (performance.now() - started) / 1000);
      onProgress({ loaded: e.loaded, total: e.total, bytesPerSec: e.loaded / secs });
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (HTTP ${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed — check your connection (and R2 CORS)"));
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    xhr.send(file);
  });
  return { tmpKey: presign.data.key, size: file.size, sha256 };
}

/** Audio length as the browser reads it (sent as a hint; the server parses the file itself). */
export function browserAudioDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (v?: number) => {
      URL.revokeObjectURL(url);
      resolve(v && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done();
    setTimeout(() => done(), 8000);
    audio.src = url;
  });
}

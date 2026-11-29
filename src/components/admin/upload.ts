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

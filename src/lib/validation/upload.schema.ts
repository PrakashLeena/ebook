import { z } from "zod";

import { sha256Hex } from "./common";

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB
/** Elaboration HTML pages are self-contained notes / animations (docs/15 P1.2). */
export const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB

export const UPLOAD_MIMES = [
  "application/pdf",
  "application/zip",
  "image/webp",
  "text/html",
  "audio/mp4",
  "audio/mpeg",
  "audio/aac",
  "audio/ogg",
] as const;

/** POST /api/admin/upload-url */
export const uploadUrlSchema = z
  .object({
    fileName: z.string().trim().min(1).max(200),
    size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
    mime: z.enum(UPLOAD_MIMES),
    sha256: sha256Hex,
  })
  .strict()
  .refine((v) => v.mime !== "text/html" || v.size <= MAX_HTML_BYTES, { message: "HTML files must be 2 MB or smaller", path: ["size"] });

export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

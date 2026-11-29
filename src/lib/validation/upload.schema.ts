import { z } from "zod";

import { sha256Hex } from "./common";

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB

/** POST /api/admin/upload-url */
export const uploadUrlSchema = z
  .object({
    fileName: z.string().trim().min(1).max(200),
    size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
    mime: z.enum(["application/pdf", "application/zip", "image/webp"]),
    sha256: sha256Hex,
  })
  .strict();

export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

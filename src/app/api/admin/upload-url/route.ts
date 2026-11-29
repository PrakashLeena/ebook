import { randomUUID } from "node:crypto";

import { withAdmin } from "@/lib/auth/route";
import { serverEnv } from "@/lib/env";
import { tmpUploadKey } from "@/lib/r2/keys";
import { presignPut } from "@/lib/r2/presign";
import { rejectCrossSite } from "@/lib/security/origin";
import { uploadUrlSchema } from "@/lib/validation/upload.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Presigned PUT into uploads/tmp/ of the PRIVATE bucket (docs/04-downloads.md §2).
 * The browser uploads directly to R2; the file is checked and moved by finaliseUpload() on save.
 */
export const POST = withAdmin(async (request) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = uploadUrlSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const { mime, size } = parsed.data;
  const key = tmpUploadKey(randomUUID(), mime);
  const expiresIn = serverEnv().R2_PRESIGN_PUT_TTL;
  const url = await presignPut("private", key, { contentType: mime, contentLength: size, ttlSeconds: expiresIn });

  return Response.json({ url, key, expiresIn }, { headers: { "Cache-Control": "no-store" } });
});

import "server-only";

import type { BucketKind } from "@/lib/r2/client";
import { watermarkKey } from "@/lib/r2/keys";
import { getObjectBytes, headObject, putObject } from "@/lib/r2/objects";

import { watermarkPdf } from "./watermark";

/**
 * Return the key of this buyer's watermarked copy (private bucket), creating it on first use:
 * wm/{orderId}/{resourceId}.pdf. Later downloads reuse the cached copy.
 */
export async function ensureWatermarked(input: {
  orderId: string;
  resourceId: string;
  source: { bucket: BucketKind; key: string };
  email: string;
}): Promise<string> {
  const key = watermarkKey(input.orderId, input.resourceId);
  if (await headObject("private", key)) return key;

  const original = await getObjectBytes(input.source.bucket, input.source.key);
  const stamped = await watermarkPdf(original, { email: input.email, orderId: input.orderId });
  await putObject("private", key, stamped, { contentType: "application/pdf", cacheControl: "private, no-store" });
  return key;
}

import "server-only";

import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { serverEnv } from "@/lib/env";
import { brandFileName } from "@/shared/i18n/labels";

import { bucketName, getS3, type BucketKind } from "./client";

/** ASCII-only Content-Disposition (Sinhala/Tamil file names break some Android download managers). */
const attachment = (fileName: string) => `attachment; filename="${brandFileName(fileName).replace(/[^A-Za-z0-9._-]/g, "_")}"`;

/**
 * Presigned GET (default TTL R2_PRESIGN_GET_TTL, clamped to 60–120 s for paid files).
 * Bundles use a longer TTL (300 s) because large ZIPs start slowly on mobile data.
 */
export async function presignGet(
  bucket: BucketKind,
  key: string,
  opts: { fileName?: string; ttlSeconds?: number; contentType?: string } = {},
): Promise<string> {
  const ttl = opts.ttlSeconds ?? serverEnv().R2_PRESIGN_GET_TTL;
  return getSignedUrl(
    getS3(),
    new GetObjectCommand({
      Bucket: bucketName(bucket),
      Key: key,
      ...(opts.fileName ? { ResponseContentDisposition: attachment(opts.fileName) } : {}),
      ...(opts.contentType ? { ResponseContentType: opts.contentType } : {}),
      ResponseCacheControl: "private, no-store",
    }),
    { expiresIn: ttl },
  );
}

/** Presigned PUT with Content-Type and Content-Length signed (the browser must send exactly these). */
export async function presignPut(
  bucket: BucketKind,
  key: string,
  opts: { contentType: string; contentLength: number; ttlSeconds?: number },
): Promise<string> {
  return getSignedUrl(
    getS3(),
    new PutObjectCommand({
      Bucket: bucketName(bucket),
      Key: key,
      ContentType: opts.contentType,
      ContentLength: opts.contentLength,
    }),
    {
      expiresIn: opts.ttlSeconds ?? serverEnv().R2_PRESIGN_PUT_TTL,
      signableHeaders: new Set(["content-type", "content-length"]),
    },
  );
}

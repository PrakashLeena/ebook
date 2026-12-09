import "server-only";

import type { Readable } from "node:stream";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

import { bucketName, getS3, type BucketKind } from "./client";

/** Free papers on the CDN never change (keys contain a content hash). */
export const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";

export type ObjectHead = { size: number; contentType?: string };

const isNotFound = (err: unknown) =>
  err instanceof NotFound ||
  (typeof err === "object" && err !== null && (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404);

export async function headObject(bucket: BucketKind, key: string): Promise<ObjectHead | null> {
  try {
    const res = await getS3().send(new HeadObjectCommand({ Bucket: bucketName(bucket), Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/** First `length` bytes of an object (magic-number checks). */
export async function readHeadBytes(bucket: BucketKind, key: string, length: number): Promise<Buffer> {
  const res = await getS3().send(
    new GetObjectCommand({ Bucket: bucketName(bucket), Key: key, Range: `bytes=0-${Math.max(0, length - 1)}` }),
  );
  return Buffer.from(await res.Body!.transformToByteArray());
}

/** Bytes [start, end) of an object (audio duration probing). */
export async function readRange(bucket: BucketKind, key: string, start: number, end: number): Promise<Uint8Array> {
  if (end <= start) return new Uint8Array();
  const res = await getS3().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key, Range: `bytes=${start}-${end - 1}` }));
  return res.Body!.transformToByteArray();
}

export async function getObjectBytes(bucket: BucketKind, key: string): Promise<Uint8Array> {
  const res = await getS3().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }));
  return res.Body!.transformToByteArray();
}

/** Node stream of an object (used to feed ZIP entries without buffering whole files). */
export async function getObjectStream(bucket: BucketKind, key: string): Promise<Readable> {
  const res = await getS3().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }));
  return res.Body as Readable;
}

export async function putObject(
  bucket: BucketKind,
  key: string,
  body: Uint8Array | Buffer,
  opts: { contentType: string; cacheControl?: string; contentDisposition?: string },
): Promise<void> {
  await getS3().send(
    new PutObjectCommand({
      Bucket: bucketName(bucket),
      Key: key,
      Body: body,
      ContentType: opts.contentType,
      ...(opts.cacheControl ? { CacheControl: opts.cacheControl } : {}),
      ...(opts.contentDisposition ? { ContentDisposition: opts.contentDisposition } : {}),
    }),
  );
}

/** Server-side copy (works across our two buckets — same R2 account). */
export async function copyObject(
  from: { bucket: BucketKind; key: string },
  to: { bucket: BucketKind; key: string },
  opts: { contentType: string; cacheControl?: string; contentDisposition?: string },
): Promise<void> {
  await getS3().send(
    new CopyObjectCommand({
      CopySource: `${bucketName(from.bucket)}/${from.key.split("/").map(encodeURIComponent).join("/")}`,
      Bucket: bucketName(to.bucket),
      Key: to.key,
      MetadataDirective: "REPLACE",
      ContentType: opts.contentType,
      ...(opts.cacheControl ? { CacheControl: opts.cacheControl } : {}),
      ...(opts.contentDisposition ? { ContentDisposition: opts.contentDisposition } : {}),
    }),
  );
}

export async function deleteObject(bucket: BucketKind, key: string): Promise<void> {
  await getS3().send(new DeleteObjectCommand({ Bucket: bucketName(bucket), Key: key }));
}

/** Every key under `prefix` (paginated; used by hard delete for rendered pages / elaboration folders). */
export async function listKeys(bucket: BucketKind, prefix: string): Promise<string[]> {
  if (!prefix || !prefix.endsWith("/")) throw new Error("listKeys needs a folder prefix ending in /");
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const res = await getS3().send(
      new ListObjectsV2Command({ Bucket: bucketName(bucket), Prefix: prefix, ContinuationToken: token, MaxKeys: 1000 }),
    );
    for (const o of res.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

/**
 * Delete many keys (batches of 1000). Missing keys count as deleted (S3 semantics), so a retry
 * after a partial failure is safe. Throws if R2 reports any per-key error.
 */
export async function deleteKeys(bucket: BucketKind, keys: string[]): Promise<void> {
  const unique = [...new Set(keys)];
  for (let i = 0; i < unique.length; i += 1000) {
    const chunk = unique.slice(i, i + 1000);
    const res = await getS3().send(
      new DeleteObjectsCommand({ Bucket: bucketName(bucket), Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true } }),
    );
    const errors = res.Errors ?? [];
    if (errors.length > 0) throw new Error(`R2 could not delete ${errors.length} object(s), e.g. ${errors[0]?.Key}: ${errors[0]?.Code ?? "error"}`);
  }
}

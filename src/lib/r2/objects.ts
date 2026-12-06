import "server-only";

import type { Readable } from "node:stream";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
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
  opts: { contentType: string; cacheControl?: string },
): Promise<void> {
  await getS3().send(
    new PutObjectCommand({
      Bucket: bucketName(bucket),
      Key: key,
      Body: body,
      ContentType: opts.contentType,
      ...(opts.cacheControl ? { CacheControl: opts.cacheControl } : {}),
    }),
  );
}

/** Server-side copy (works across our two buckets — same R2 account). */
export async function copyObject(
  from: { bucket: BucketKind; key: string },
  to: { bucket: BucketKind; key: string },
  opts: { contentType: string; cacheControl?: string },
): Promise<void> {
  await getS3().send(
    new CopyObjectCommand({
      CopySource: `${bucketName(from.bucket)}/${from.key.split("/").map(encodeURIComponent).join("/")}`,
      Bucket: bucketName(to.bucket),
      Key: to.key,
      MetadataDirective: "REPLACE",
      ContentType: opts.contentType,
      ...(opts.cacheControl ? { CacheControl: opts.cacheControl } : {}),
    }),
  );
}

export async function deleteObject(bucket: BucketKind, key: string): Promise<void> {
  await getS3().send(new DeleteObjectCommand({ Bucket: bucketName(bucket), Key: key }));
}

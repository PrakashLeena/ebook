import "server-only";

import { S3Client } from "@aws-sdk/client-s3";

import { requireServerEnv, serverEnv } from "@/lib/env";

let client: S3Client | undefined;

/** S3-compatible client for Cloudflare R2 (created lazily; credentials never leave the server). */
export function getS3(): S3Client {
  client ??= new S3Client({
    region: "auto",
    endpoint: serverEnv().R2_ENDPOINT ?? `https://${requireServerEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    ...(serverEnv().R2_ENDPOINT ? { forcePathStyle: true } : {}), // local stub (R2_ENDPOINT): bucket in the path
    credentials: {
      accessKeyId: requireServerEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requireServerEnv("R2_SECRET_ACCESS_KEY"),
    },
    // R2: only add CRC checksums when an operation requires them. The SDK default would sign
    // a checksum of an *empty* body into presigned PUT URLs (x-amz-checksum-crc32=AAAAAA==).
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

export type BucketKind = "public" | "private";

/** Real bucket name for "public" (free papers, CDN) or "private" (paid, wm copies, bundles, uploads). */
export function bucketName(kind: BucketKind): string {
  const env = serverEnv();
  return kind === "public" ? env.R2_PUBLIC_BUCKET : env.R2_PRIVATE_BUCKET;
}

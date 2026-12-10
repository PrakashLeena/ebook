import "server-only";

import mongoose from "mongoose";

import { requireServerEnv } from "@/lib/env";

import { isTransientDnsError } from "./client-cache";

/**
 * sanitizeFilter: any `{ $op: ... }` object inside a query filter is wrapped in `$eq`, so
 * user input like `{ "$ne": null }` can never become an operator. Our own intentional
 * operators must be marked with `trusted()` from ./trusted (see CLAUDE.md rule 15).
 */
mongoose.set("strictQuery", true);
mongoose.set("sanitizeFilter", true);

export const DEFAULT_DB_NAME = "ebook";

/** True when the URI names a database: mongodb+srv://host/<db>?… */
export const hasDbName = (uri: string) => /^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);

type MongooseCache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as typeof globalThis & { __mongoose?: MongooseCache };
const cache: MongooseCache = (globalForMongoose.__mongoose ??= { conn: null, promise: null });


const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectWithRetry(uri: string, attempts = 3): Promise<typeof mongoose> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await mongoose.connect(uri, {
        // A URI without a database path would silently use "test"; default to "ebook" instead.
        ...(hasDbName(uri) ? {} : { dbName: DEFAULT_DB_NAME }),
        bufferCommands: false,
        // docs/18 S7.4: every serverless instance opens its own pool. Atlas M0 allows 500 connections,
        // so keep each pool small and let idle sockets close between bursts.
        maxPoolSize: 5,
        maxIdleTimeMS: 60_000,
        serverSelectionTimeoutMS: 10_000,
      });
    } catch (err) {
      if (attempt >= attempts || !isTransientDnsError(err)) throw err;
      await sleep(500 * attempt);
    }
  }
}

/** Cached connection (survives dev HMR and warm serverless invocations). */
export async function connectDb(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  cache.promise ??= connectWithRetry(requireServerEnv("MONGODB_URI"));

  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null; // allow a retry on the next call
    throw err;
  }
  return cache.conn;
}

/** For scripts/tests: close the cached connection. */
export async function disconnectDb(): Promise<void> {
  if (cache.conn) await cache.conn.disconnect();
  cache.conn = null;
  cache.promise = null;
}

import "server-only";

import { type Db, MongoClient } from "mongodb";

import { requireServerEnv } from "@/lib/env";

import { type ClientCache, createClientCache } from "./client-cache";
import { DEFAULT_DB_NAME, hasDbName } from "./connect";

/**
 * The MongoClient Better Auth uses (users, sessions, accounts, verifications). Connected before
 * use and rebuilt if it ever closes — see ./client-cache. Nothing connects at import time.
 */
const globalForAuthDb = globalThis as typeof globalThis & { __authMongo?: ClientCache<MongoClient> };

function cache(): ClientCache<MongoClient> {
  return (globalForAuthDb.__authMongo ??= createClientCache({
    create: () => new MongoClient(requireServerEnv("MONGODB_URI"), { maxPoolSize: 10, serverSelectionTimeoutMS: 10_000 }),
  }));
}

export const authDbName = (uri: string) => (hasDbName(uri) ? undefined : DEFAULT_DB_NAME);

/** A connected client and its database. */
export async function getAuthMongo(): Promise<{ client: MongoClient; db: Db }> {
  const client = await cache().get();
  return { client, db: client.db(authDbName(requireServerEnv("MONGODB_URI"))) };
}

/** Drop a client that reported "Topology is closed"; the next request connects a new one. */
export const invalidateAuthMongo = (client?: MongoClient) => cache().invalidate(client);

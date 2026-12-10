/**
 * docs/18 S7.5: copy the PUBLIC catalog (subjects, categories, sources, presets, dictionary,
 * published resources and MCQ sets) from the production database into a separate load-test
 * database, so a preview deployment can be load-tested without touching production.
 *
 * Reads production (MONGODB_URI from .env.local) — never writes to it. Writes only to
 * LOADTEST_MONGODB_URI from .env.loadtest.local. No users, orders, entitlements or sessions.
 *
 *   npm run loadtest:copy              # dry run: counts only
 *   npm run loadtest:copy -- --apply   # replace the test DB's catalog copies
 */
import { loadEnvConfig } from "@next/env";
import { existsSync, readFileSync } from "node:fs";
import mongoose from "mongoose";

loadEnvConfig(process.cwd());

function loadtestUri(): string {
  // A variable set in your own terminal wins (keeps the secret out of files); else the file.
  if (process.env.LOADTEST_MONGODB_URI) return process.env.LOADTEST_MONGODB_URI.trim();
  if (!existsSync(".env.loadtest.local")) throw new Error("Set LOADTEST_MONGODB_URI (terminal) or .env.loadtest.local");
  const raw = readFileSync(".env.loadtest.local", "utf8");
  const m = /^LOADTEST_MONGODB_URI=(.+)$/m.exec(raw);
  if (!m) throw new Error("LOADTEST_MONGODB_URI missing in .env.loadtest.local");
  return m[1].trim().replace(/^["']|["']$/g, "");
}

const hostOf = (uri: string) => new URL(uri.replace(/^mongodb(\+srv)?:/, "http:")).host.toLowerCase();
const dbOf = (uri: string) => new URL(uri.replace(/^mongodb(\+srv)?:/, "http:")).pathname.replace(/^\//, "") || "ebook";

const COPY: { name: string; filter: Record<string, unknown> }[] = [
  { name: "subjects", filter: {} },
  { name: "categories", filter: {} },
  { name: "sources", filter: {} },
  { name: "packagepresets", filter: {} },
  { name: "dictionaryterms", filter: {} },
  { name: "resources", filter: { status: "published" } },
  { name: "mcqsets", filter: { status: "published" } },
];

async function main() {
  const apply = process.argv.includes("--apply");
  const prodUri = process.env.MONGODB_URI;
  if (!prodUri) throw new Error("MONGODB_URI (production) not set");
  const testUri = loadtestUri();
  if (hostOf(prodUri) === hostOf(testUri)) throw new Error("Refusing: the load-test database is on the production cluster host");

  const prod = await mongoose.createConnection(prodUri, { dbName: dbOf(prodUri), maxPoolSize: 2 }).asPromise();
  const test = await mongoose.createConnection(testUri, { dbName: dbOf(testUri), maxPoolSize: 2 }).asPromise();
  try {
    // A real store database has orders/users; refuse to overwrite one by mistake.
    for (const guard of ["orders", "user", "entitlements"]) {
      const n = await test.db!.collection(guard).estimatedDocumentCount();
      if (n > 0) throw new Error(`Refusing: target already has ${n} docs in "${guard}" — not an empty test database`);
    }
    for (const { name, filter } of COPY) {
      const docs = await prod.db!.collection(name).find(filter).toArray();
      console.log(`${name}: ${docs.length}${apply ? " → copied" : " (dry run)"}`);
      if (!apply) continue;
      await test.db!.collection(name).deleteMany({});
      if (docs.length) await test.db!.collection(name).insertMany(docs);
    }
    if (apply) await test.db!.collection("_loadtest").updateOne({ _id: "marker" as never }, { $set: { copiedAt: new Date() } }, { upsert: true });
  } finally {
    await prod.close();
    await test.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

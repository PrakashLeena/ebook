/**
 * READ-ONLY diagnostics (docs/16 F2/F3):   npm run diag:sessions [-- --email you@example.com]
 *
 * Prints, without tokens or full emails:
 *  - which database / Atlas region the configured MONGODB_URI reaches (hello → tags) and the
 *    round-trip time of a ping from this machine;
 *  - how Better Auth stores `session.userId` (ObjectId vs string) — the device-limit check
 *    queries by it;
 *  - per student (or only --email): active sessions, newest first, with createdAt, UA family and
 *    whether the device check accepted it before docs/16 F2 and accepts it now.
 * Changes nothing.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const mask = (email: string) => email.replace(/^(.)(.*)(@.*)$/, (_m, a: string, b: string, c: string) => `${a}${"*".repeat(Math.min(b.length, 6))}${c}`);

function uaFamily(ua?: string): string {
  if (!ua) return "unknown";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "other";
  const br = /EdgA?\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "other";
  return `${os} ${br}`;
}

async function main() {
  const emailArg = process.argv.indexOf("--email");
  const onlyEmail = emailArg > 0 ? process.argv[emailArg + 1]?.trim().toLowerCase() : undefined;

  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const conn = await connectDb();
  try {
    const db = conn.connection.db!;
    const hello = (await db.admin().command({ hello: 1 })) as { tags?: Record<string, string>; me?: string; setName?: string };
    const pings: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      await db.command({ ping: 1 });
      pings.push(Math.round(performance.now() - t));
    }
    console.log("database:", db.databaseName);
    console.log("atlas tags:", JSON.stringify(hello.tags ?? {}), "| node:", (hello.me ?? "?").replace(/^[^.]+/, "…"));
    console.log("ping ms from this machine:", pings.join(", "));

    const sessions = db.collection("session");
    const users = db.collection("user");
    const sample = await sessions.findOne({}, { projection: { userId: 1 } });
    console.log("session.userId stored as:", sample ? (typeof sample.userId === "string" ? "string" : sample.userId?.constructor?.name) : "(no sessions)");

    const filter: Record<string, unknown> = onlyEmail ? { email: onlyEmail } : { role: "STUDENT" };
    const list = await users.find(filter, { projection: { email: 1, role: 1 } }).toArray();
    const now = new Date();
    for (const u of list) {
      const rows = await sessions
        // trusted-check-ignore: raw driver, read-only diagnostics
        .find({ userId: { $in: [u._id, String(u._id)] }, expiresAt: { $gt: now } }, { projection: { createdAt: 1, updatedAt: 1, userAgent: 1, userId: 1 } })
        .sort({ createdAt: -1 })
        .toArray();
      if (rows.length === 0 && !onlyEmail) continue;
      // Before docs/16 F2 requireLibraryUser() looked sessions up by the *string* id; now by either form, newest two.
      // trusted-check-ignore: raw driver, read-only diagnostics
      const oldOk = await sessions.find({ userId: String(u._id), expiresAt: { $gt: now } }).sort({ createdAt: -1 }).limit(2).project({ _id: 1 }).toArray();
      const before = new Set(oldOk.map((r) => String(r._id)));
      const after = new Set(rows.slice(0, 2).map((r) => String(r._id)));
      console.log(`
${mask(String(u.email))} (${u.role}) — ${rows.length} active session(s)`);
      rows.forEach((r, i) =>
        console.log(
          `  #${i + 1} created ${r.createdAt?.toISOString?.() ?? "?"} · last ${r.updatedAt?.toISOString?.() ?? "?"} · ${uaFamily(r.userAgent)} · userId ${typeof r.userId === "string" ? "string" : "ObjectId"} · device check old: ${before.has(String(r._id)) ? "PASS" : "401"} / fixed: ${after.has(String(r._id)) ? "PASS" : "401"}`,
        ),
      );
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

/**
 * Promote an existing user to ADMIN:   npm run make-admin -- you@example.com
 * Demote back to USER:                 npm run make-admin -- you@example.com --demote
 *
 * Usually not needed: the first login of an ADMIN_EMAILS address creates the account as ADMIN.
 * The email must be in ADMIN_EMAILS to log in at all. Writes an audit log entry.
 */
import { loadEnvConfig } from "@next/env";
import { z } from "zod";

loadEnvConfig(process.cwd());

async function main() {
  const args = process.argv.slice(2);
  const demote = args.includes("--demote");
  const parsed = z.email().safeParse(args.find((a) => !a.startsWith("--"))?.trim().toLowerCase());
  if (!parsed.success) {
    console.error("Usage: npm run make-admin -- <email> [--demote]");
    process.exit(1);
  }
  const email = parsed.data;
  const role = demote ? "USER" : "ADMIN";

  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { AuditLog } = await import("@/lib/db/models");
  const conn = await connectDb();

  try {
    const db = conn.connection.db;
    if (!db) throw new Error("No database handle");
    const users = db.collection<{ email: string; role?: string }>("user");
    const user = await users.findOne({ email });
    if (!user) {
      console.error(`No user with email ${email}. Add it to ADMIN_EMAILS and log in once at /admin/login.`);
      process.exitCode = 1;
      return;
    }
    if (user.role === role) {
      console.log(`${email} is already ${role}.`);
      return;
    }
    await users.updateOne({ _id: user._id }, { $set: { role, updatedAt: new Date() } });
    await AuditLog.create({
      action: "user.role",
      targetType: "user",
      targetId: String(user._id),
      before: { role: user.role ?? "USER" },
      after: { role },
      ua: "scripts/make-admin.ts",
    });
    console.log(`${email} is now ${role}. Log out and in again if you were already logged in.`);
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

/**
 * Attach legacy guest orders to student accounts (by verified email) and drop the
 * legacy guest-token fields (downloadTokenHash, checkoutNonceHash, returnLinkSealed).
 *
 *   npm run migrate:student-orders -- --dry-run   # print counts only
 *   npm run migrate:student-orders                # apply
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const DRY_RUN = process.argv.includes("--dry-run");

type AccountRow = { _id?: unknown; id?: unknown; email?: unknown; role?: unknown };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function main() {
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { attachGuestOrders, normalizeAccountEmail } = await import("@/lib/auth/student-accounts");

  const conn = await connectDb();
  console.info(`Connected to database "${conn.connection.name}"${DRY_RUN ? " (dry run)" : ""}`);
  try {
    const db = conn.connection.db!;
    const orders = db.collection("orders");
    const users = await db.collection<AccountRow>("user").find({ role: "STUDENT" }).toArray();
    let attachedUsers = 0;
    let unlinkedOrders = 0;
    for (const user of users) {
      const userId = String(user._id ?? user.id ?? "");
      const email = typeof user.email === "string" ? normalizeAccountEmail(user.email) : "";
      if (!userId || !email) continue;
      attachedUsers += 1;
      if (DRY_RUN) {
        unlinkedOrders += await orders.countDocuments({
          // trusted-check-ignore: raw driver collection, not sanitized
          userId: { $exists: false },
          "buyer.email": new RegExp(`^${escapeRe(email)}$`, "i"),
        });
        continue;
      }
      await attachGuestOrders(userId, email);
    }
    const legacyFilter = {
      // trusted-check-ignore: raw driver collection, not sanitized
      $or: [{ downloadTokenHash: { $exists: true } }, { checkoutNonceHash: { $exists: true } }, { returnLinkSealed: { $exists: true } }],
    };
    if (DRY_RUN) {
      console.info("student order migration (dry run)", {
        studentAccounts: attachedUsers,
        guestOrdersToLink: unlinkedOrders,
        ordersWithLegacyTokenFields: await orders.countDocuments(legacyFilter),
        totalOrders: await orders.countDocuments({}),
      });
      return;
    }
    const legacyTokens = await orders.updateMany(legacyFilter, {
      $unset: { downloadTokenHash: "", checkoutNonceHash: "", returnLinkSealed: "" },
    });
    console.info("student order migration complete", {
      checkedStudentAccounts: attachedUsers,
      clearedLegacyTokenRecords: legacyTokens.modifiedCount,
    });
  } finally {
    await disconnectDb();
  }
}

main().catch((error: unknown) => {
  console.error("student order migration failed", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

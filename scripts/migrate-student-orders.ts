import { connectDb } from "@/lib/db/connect";
import { attachGuestOrders, normalizeAccountEmail } from "@/lib/auth/student-accounts";

type AccountRow = { _id?: unknown; id?: unknown; email?: unknown; role?: unknown };

async function main() {
  const conn = await connectDb();
  const users = await conn.connection.db!.collection<AccountRow>("user").find({ role: "STUDENT" }).toArray();
  let attachedUsers = 0;
  for (const user of users) {
    const userId = String(user._id ?? user.id ?? "");
    const email = typeof user.email === "string" ? normalizeAccountEmail(user.email) : "";
    if (!userId || !email) continue;
    await attachGuestOrders(userId, email);
    attachedUsers += 1;
  }
  const legacyTokens = await conn.connection.db!.collection("orders").updateMany(
    {},
    { $unset: { downloadTokenHash: "", checkoutNonceHash: "", returnLinkSealed: "" } },
  );
  console.info("student order migration complete", {
    checkedStudentAccounts: attachedUsers,
    clearedLegacyTokenRecords: legacyTokens.modifiedCount,
  });
}

main().catch((error: unknown) => {
  console.error("student order migration failed", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

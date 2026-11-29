/**
 * Send a PayHere-style notify to our webhook — for sandbox/local testing only.
 *
 *   npm run payhere:notify -- <orderId>                     # valid, status 2 (paid)
 *   npm run payhere:notify -- <orderId> --status -1         # valid cancel
 *   npm run payhere:notify -- <orderId> --tamper-amount 1.00  # signed for the real amount, sent with another
 *   npm run payhere:notify -- <orderId> --url http://localhost:3000
 *
 * The amount comes from the order in the DB. The merchant secret is read from env and is never
 * printed. Refuses to run when PAYHERE_MODE=live.
 */
import { createHash } from "node:crypto";

import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const md5U = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const orderId = process.argv.slice(2).find((a) => /^EB-[A-Za-z0-9_-]{16}$/.test(a));
  if (!orderId) throw new Error("Usage: npm run payhere:notify -- <EB-orderId> [--status 2|0|-1|-2|-3] [--tamper-amount 1.00] [--url http://localhost:3000]");
  if (process.env.PAYHERE_MODE === "live") throw new Error("Refusing to forge notifications in live mode.");
  const merchantId = process.env.PAYHERE_MERCHANT_ID;
  const secret = process.env.PAYHERE_MERCHANT_SECRET;
  if (!merchantId || !secret) throw new Error("PAYHERE_MERCHANT_ID / PAYHERE_MERCHANT_SECRET are not set in .env.local");

  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { Order } = await import("@/lib/db/models");
  const { formatAmount } = await import("@/lib/payhere/hash");
  await connectDb();
  const order = await Order.findOne({ orderId }, { amountCents: 1, currency: 1 }).lean();
  await disconnectDb();
  if (!order) throw new Error(`No order ${orderId}`);

  const status = arg("--status") ?? "2";
  const realAmount = formatAmount(order.amountCents);
  const signature = md5U(merchantId + orderId + realAmount + order.currency + status + md5U(secret));
  const sentAmount = arg("--tamper-amount") ?? realAmount;

  const body = new URLSearchParams({
    merchant_id: merchantId,
    order_id: orderId,
    payment_id: `TEST${Date.now()}`,
    payhere_amount: sentAmount,
    payhere_currency: order.currency,
    status_code: status,
    md5sig: signature,
    status_message: "Local test notification",
    method: "TEST",
    card_no: "************1292",
  });
  const base = (arg("--url") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const res = await fetch(`${base}/api/payhere/notify`, { method: "POST", body });
  console.log(`POST ${base}/api/payhere/notify  status_code=${status} amount=${sentAmount}${sentAmount !== realAmount ? ` (signed for ${realAmount})` : ""} → HTTP ${res.status} ${await res.text()}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

import "server-only";

import { Types } from "mongoose";

import { siteConfig } from "@/config/site";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { sendEmail } from "@/lib/email/send";
import { publicEnv } from "@/lib/env";
import { formatPrice } from "@/lib/format";
import { isLang, type Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

/** Receipt after a PAID notify (sent in the background; failures are logged, never thrown). */
export async function sendReceipt(orderId: string): Promise<void> {
  try {
    const conn = await connectDb();
    const order = await Order.findOne({ orderId, status: "PAID" }).lean();
    if (!order) return;
    const user = await conn.connection.db!.collection<{ email: string }>("user").findOne({ _id: new Types.ObjectId(String(order.userId)) });
    if (!user?.email) return;
    const lang: Lang = isLang(order.lang) ? order.lang : "en";
    const item = order.items[0];
    const title = item.titleSnapshot[lang] || item.titleSnapshot.en || "e-book";
    const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");

    await sendEmail({
      to: user.email,
      subject: `e-book receipt ${order.orderId}`,
      text: [
        `${t(lang, "paymentSuccess")} — ${title}`,
        "",
        `Order: ${order.orderId}`,
        `Amount: ${formatPrice(order.amountCents, "en")} (LKR)`,
        `Paid: ${new Date(order.paidAt ?? Date.now()).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })}`,
        "",
        `${t(lang, "myPurchases")}: ${site}/${lang}/account`,
        "",
        `Questions or a faulty file? ${siteConfig.contactEmail}`,
      ].join("\n"),
    });
  } catch (err) {
    console.error("receipt email failed", { orderId, error: err instanceof Error ? err.message : String(err) });
  }
}

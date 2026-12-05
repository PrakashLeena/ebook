import "server-only";

import { siteConfig } from "@/config/site";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { sendEmail } from "@/lib/email/send";
import { formatPrice } from "@/lib/format";
import { isLang, type Lang } from "@/shared/i18n/locales";
import { trusted } from "@/lib/db/trusted";
import { SITE_NAME } from "@/shared/brand";

/** Send a non-secret payment receipt directing the verified buyer to their owned library. */
export async function sendLibraryReceipt(orderId: string): Promise<void> {
  try {
    await connectDb();
    const order = await Order.findOne(
      { orderId, status: "PAID", userId: trusted({ $exists: true }) },
      { buyer: 1, lang: 1, items: 1, amountCents: 1, paidAt: 1 },
    ).lean();
    if (!order?.buyer?.email) return;

    const lang: Lang = isLang(order.lang) ? order.lang : "en";
    const title = order.items[0]?.titleSnapshot[lang] || order.items[0]?.titleSnapshot.en || SITE_NAME;
    const library = `${siteConfig.url.replace(/\/+$/, "")}/${lang}/library`;
    await sendEmail({
      to: order.buyer.email,
      subject: `${SITE_NAME}: payment receipt — ${orderId}`,
      text: [
        `Payment confirmed: ${title}`,
        "",
        `Open your Library: ${library}`,
        "",
        `Order: ${orderId}`,
        `Amount: ${formatPrice(order.amountCents, "en")} (LKR)`,
        `Paid: ${new Date(order.paidAt ?? Date.now()).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })}`,
        "",
        `Questions? ${siteConfig.contactEmail}`,
      ].join("\n"),
    });
  } catch (err) {
    console.error("library receipt failed", { orderId, error: err instanceof Error ? err.message : String(err) });
  }
}

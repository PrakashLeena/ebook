import "server-only";

import { siteConfig } from "@/config/site";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { sendEmail } from "@/lib/email/send";
import { formatPrice } from "@/lib/format";
import { isLang, type Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

import { downloadPageUrl } from "./orders";

/**
 * Email the buyer their private download link (after a PAID notify, a resend-link request or an
 * admin resend). The token is passed in memory — it is never stored or logged. Failures are
 * logged and never thrown (this runs in after()).
 */
export async function sendDownloadLinkEmail(orderId: string, token: string, reason: "paid" | "resend"): Promise<void> {
  try {
    await connectDb();
    const order = await Order.findOne({ orderId, status: "PAID" }, { buyer: 1, lang: 1, items: 1, amountCents: 1, paidAt: 1 }).lean();
    if (!order?.buyer?.email) return;
    const lang: Lang = isLang(order.lang) ? order.lang : "en";
    const item = order.items[0];
    const title = item.titleSnapshot[lang] || item.titleSnapshot.en || "e-book";
    const link = downloadPageUrl(lang, orderId, token);

    await sendEmail({
      to: order.buyer.email,
      subject: reason === "paid" ? `e-book: your download — ${orderId}` : `e-book: your new download link — ${orderId}`,
      text: [
        reason === "paid" ? `${t(lang, "paymentSuccess")} — ${title}` : title,
        "",
        `${t(lang, "download")}: ${link}`,
        "",
        "Keep this link private. It works only for this order and its download limit.",
        reason === "resend" ? "Any older link for this order no longer works." : "",
        "",
        `Order: ${orderId}`,
        `Amount: ${formatPrice(order.amountCents, "en")} (LKR)`,
        `Paid: ${new Date(order.paidAt ?? Date.now()).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })}`,
        "",
        `${t(lang, "lostLink")}: ${siteConfig.url.replace(/\/+$/, "")}/${lang}/resend-link`,
        `Questions or a faulty file? ${siteConfig.contactEmail}`,
      ]
        .filter((line, i, all) => line !== "" || all[i - 1] !== "")
        .join("\n"),
    });
  } catch (err) {
    console.error("download link email failed", { orderId, reason, error: err instanceof Error ? err.message : String(err) });
  }
}

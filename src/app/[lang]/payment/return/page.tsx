import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { ReturnStatus } from "@/components/store/ReturnStatus";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { t } from "@/lib/i18n/ui";
import { hasCheckoutCookie } from "@/lib/payments/checkout-cookie";
import { effectiveStatus } from "@/lib/payments/expiry";
import { takeReturnLink } from "@/lib/payments/orders";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/payment/return">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "paymentPending"), robots: { index: false, follow: false } };
}

/**
 * "/[lang]/payment/return?order_id=" — PayHere sends the buyer back here. No login: the order's
 * status (and its one-time download link) is shown ONLY to the browser holding this order's
 * HttpOnly checkout cookie. Anyone else (another device, a shared URL) just sees "check your
 * email". Nothing is unlocked by this page — the notify webhook did that.
 */
export default async function PaymentReturnPage({ params, searchParams }: PageProps<"/[lang]/payment/return">) {
  const lang = langParam((await params).lang);
  const raw = (await searchParams).order_id;
  const orderId = orderIdSchema.safeParse(Array.isArray(raw) ? raw[0] : raw);
  if (!orderId.success) notFound();

  await connectDb();
  const order = await Order.findOne({ orderId: orderId.data }, { status: 1, items: 1, expiresAt: 1, checkoutNonceHash: 1 }).lean();
  const owner = order ? await hasCheckoutCookie(orderId.data, order.checkoutNonceHash) : false;
  const status = order && owner ? effectiveStatus(order) : null;
  const downloadUrl = status === "PAID" ? await takeReturnLink(orderId.data, lang) : null;

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/payment/return?order_id=${orderId.data}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "orderLabel"), href: `/${lang}/payment/return?order_id=${orderId.data}` },
      ]}
    >
      <div className="mx-auto flex max-w-sm flex-col gap-3 py-6">
        <p className="text-center text-xs text-ink-2">
          {t(lang, "orderLabel")} {orderId.data}
        </p>
        {order && status ? (
          <ReturnStatus
            orderId={orderId.data}
            lang={lang}
            initial={{ status, resourceId: String(order.items[0].resourceId), downloadUrl }}
            strings={{
              success: t(lang, "paymentSuccess"),
              pending: t(lang, "paymentPending"),
              pendingHint: t(lang, "paymentPendingHint"),
              failed: t(lang, "paymentFailed"),
              download: t(lang, "download"),
              saveLinkOnce: t(lang, "saveLinkOnce"),
              checkEmail: t(lang, "checkEmailForLink"),
              lostLink: t(lang, "lostLink"),
              tryAgain: t(lang, "tryAgain"),
            }}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 text-center" data-status="unknown">
            <Mail aria-hidden size={40} className="text-ink-2" />
            <p className="text-sm">{t(lang, "checkEmailForLink")}</p>
            <Link href={`/${lang}/resend-link`} className="text-sm underline">
              {t(lang, "lostLink")}
            </Link>
          </div>
        )}
      </div>
    </PageShell>
  );
}

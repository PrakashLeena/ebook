import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { ReturnStatus } from "@/components/store/ReturnStatus";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { t } from "@/shared/i18n/ui";
import { getSession } from "@/lib/auth/session";
import { effectiveStatus } from "@/lib/payments/expiry";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/payment/return">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "paymentPending"), robots: { index: false, follow: false } };
}

/**
 * The signed-in owner can see their order status; shared return URLs reveal no order details.
 * Payment is recognized only by the verified PayHere notify webhook.
 */
export default async function PaymentReturnPage({ params, searchParams }: PageProps<"/[lang]/payment/return">) {
  const lang = langParam((await params).lang);
  const raw = (await searchParams).order_id;
  const orderId = orderIdSchema.safeParse(Array.isArray(raw) ? raw[0] : raw);
  if (!orderId.success) notFound();

  await connectDb();
  const [order, session] = await Promise.all([
    Order.findOne({ orderId: orderId.data }, { status: 1, items: 1, expiresAt: 1, userId: 1 }).lean(),
    getSession(),
  ]);
  const owner = Boolean(order && session && order.userId === session.user.id);
  const status = order && owner ? effectiveStatus(order) : null;
  const libraryUrl = status === "PAID" ? `/${lang}/library` : null;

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
        {order && status ? (
          <>
            <p className="text-center text-xs text-ink-2">
              {t(lang, "orderLabel")} {orderId.data}
            </p>
            <ReturnStatus
              orderId={orderId.data}
              lang={lang}
              initial={{ status, resourceId: String(order.items[0].resourceId), libraryUrl }}
              strings={{
                success: t(lang, "paymentSuccess"),
                pending: t(lang, "paymentPending"),
                pendingHint: t(lang, "paymentPendingHint"),
                failed: t(lang, "paymentFailed"),
                openLibrary: t(lang, "myLibrary"),
                receiptHint: t(lang, "libraryReceiptHint"),
                checkEmail: t(lang, "checkEmailForLink"),
                lostLink: t(lang, "accountTitle"),
                tryAgain: t(lang, "tryAgain"),
              }}
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center" data-status="unknown">
            <Mail aria-hidden size={40} className="text-ink-2" />
            <p className="text-sm">{t(lang, "checkEmailForLink")}</p>
            <Link href={`/${lang}/login?next=${encodeURIComponent(`/${lang}/account`)}`} className="text-sm underline">
              {t(lang, "login")}
            </Link>
          </div>
        )}
      </div>
    </PageShell>
  );
}

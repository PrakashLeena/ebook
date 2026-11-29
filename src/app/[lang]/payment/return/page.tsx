import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { ReturnStatus } from "@/components/store/ReturnStatus";
import { requireUserPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { t } from "@/lib/i18n/ui";
import { effectiveStatus } from "@/lib/payments/expiry";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/payment/return">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "paymentPending"), robots: { index: false, follow: false } };
}

/**
 * "/[lang]/payment/return?order_id=" — PayHere sends the buyer back here. The order is read
 * ONLY if it belongs to the session user (else 404). Nothing is unlocked by this page.
 */
export default async function PaymentReturnPage({ params, searchParams }: PageProps<"/[lang]/payment/return">) {
  const lang = langParam((await params).lang);
  const raw = (await searchParams).order_id;
  const orderId = orderIdSchema.safeParse(Array.isArray(raw) ? raw[0] : raw);
  if (!orderId.success) notFound();
  const user = await requireUserPage(lang, `/${lang}/payment/return?order_id=${orderId.data}`);

  await connectDb();
  const userId = new Types.ObjectId(user.id);
  const order = await Order.findOne({ orderId: orderId.data, userId }, { status: 1, items: 1, expiresAt: 1 }).lean();
  if (!order) notFound();
  const status = effectiveStatus(order);
  const resourceId = order.items[0].resourceId;
  let downloadsLeft: number | undefined;
  if (status === "PAID") {
    const [ent, res] = await Promise.all([
      Entitlement.findOne({ userId, resourceId, revoked: false }, { downloadsUsed: 1 }).lean(),
      Resource.findById(resourceId, { maxDownloadsPerPurchase: 1 }).lean(),
    ]);
    if (ent && res) downloadsLeft = Math.max(0, res.maxDownloadsPerPurchase - ent.downloadsUsed);
  }

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/payment/return?order_id=${orderId.data}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "myPurchases"), href: `/${lang}/account` },
      ]}
    >
      <div className="mx-auto flex max-w-sm flex-col gap-3 py-6">
        <p className="text-center text-xs text-ink-2">
          {t(lang, "orderLabel")} {orderId.data}
        </p>
        <ReturnStatus
          orderId={orderId.data}
          lang={lang}
          initial={{ status, resourceId: String(resourceId), downloadsLeft }}
          strings={{
            success: t(lang, "paymentSuccess"),
            pending: t(lang, "paymentPending"),
            pendingHint: t(lang, "paymentPendingHint"),
            failed: t(lang, "paymentFailed"),
            download: t(lang, "download"),
            downloadsLeft: t(lang, "downloadsLeft"),
            myPurchases: t(lang, "myPurchases"),
            tryAgain: t(lang, "tryAgain"),
          }}
        />
      </div>
    </PageShell>
  );
}

import { Types } from "mongoose";
import { CircleX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { getSession } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { t } from "@/lib/i18n/ui";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/payment/cancel">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "paymentCancelled"), robots: { index: false, follow: false } };
}

/** "/[lang]/payment/cancel" — nothing changes on our side; offer "Try again" for the buyer's own order. */
export default async function PaymentCancelPage({ params, searchParams }: PageProps<"/[lang]/payment/cancel">) {
  const lang = langParam((await params).lang);
  const raw = (await searchParams).order_id;
  const orderId = orderIdSchema.safeParse(Array.isArray(raw) ? raw[0] : raw);

  let retryHref = `/${lang}/books`;
  const session = await getSession();
  if (orderId.success && session) {
    await connectDb();
    const order = await Order.findOne({ orderId: orderId.data, userId: new Types.ObjectId(session.user.id) }, { items: 1 }).lean();
    if (order) retryHref = `/${lang}/checkout/${String(order.items[0].resourceId)}`;
  }

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs("/payment/cancel")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "paymentCancelled"), href: `/${lang}/payment/cancel` },
      ]}
    >
      <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-6 text-center">
        <CircleX aria-hidden size={40} className="text-ink-2" />
        <h1 className="text-lg font-bold">{t(lang, "paymentCancelled")}</h1>
        <p className="text-sm text-ink-2">{t(lang, "paymentCancelledHint")}</p>
        <Link href={retryHref} className="flex min-h-12 w-full items-center justify-center rounded-[10px] bg-ink px-4 font-bold text-white">
          {t(lang, "tryAgain")}
        </Link>
      </div>
    </PageShell>
  );
}

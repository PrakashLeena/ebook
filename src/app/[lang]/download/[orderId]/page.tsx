import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { siteConfig } from "@/config/site";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { t, tf } from "@/lib/i18n/ui";
import { decideDownloadAccess } from "@/lib/payments/access";
import { downloadTokenSchema, orderIdSchema } from "@/lib/validation/checkout.schema";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/download/[orderId]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  // The URL carries the secret token: never index it, never send it on as a Referer.
  return { title: t(lang, "downloadTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/**
 * "/[lang]/download/[orderId]?t=<token>" — the page the emailed link opens. No login: the token is
 * checked (constant-time against Order.downloadTokenHash) together with PAID + not revoked; any
 * failure is a 403. Viewing this page never spends a download — the button POSTs the token to
 * /api/orders/[orderId]/download (so email link scanners can't use them up).
 */
export default async function OrderDownloadPage({ params, searchParams }: PageProps<"/[lang]/download/[orderId]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const sp = await searchParams;
  const orderId = orderIdSchema.safeParse(p.orderId);
  const token = downloadTokenSchema.safeParse(Array.isArray(sp.t) ? sp.t[0] : sp.t);
  if (!orderId.success || !token.success) forbidden();

  await connectDb();
  const order = await Order.findOne({ orderId: orderId.data }, { status: 1, downloadTokenHash: 1, items: 1 }).lean();
  const [entitlement, resource] = order
    ? await Promise.all([
        Entitlement.findOne({ orderId: orderId.data }, { revoked: 1, downloadsUsed: 1 }).lean(),
        Resource.findById(order.items[0].resourceId, { maxDownloadsPerPurchase: 1 }).lean(),
      ])
    : [null, null];
  const access = decideDownloadAccess(order, token.data, entitlement, resource?.maxDownloadsPerPurchase ?? 0);
  if (!access.ok || !order) forbidden();

  const item = order.items[0];
  const title = item.titleSnapshot[lang] || item.titleSnapshot.en;
  const langPaths = Object.fromEntries(LANGS.map((l) => [l, `/${l}/download/${orderId.data}?t=${token.data}`])) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "downloadTitle"), href: `/${lang}/download/${orderId.data}?t=${token.data}` },
      ]}
    >
      <div className="mx-auto flex max-w-sm flex-col gap-3 py-6 text-center">
        <h1 className="text-[22px] font-extrabold">{t(lang, "downloadTitle")}</h1>
        <p className="font-semibold">{title}</p>
        <p className="text-xs text-ink-2">
          {t(lang, "orderLabel")} {orderId.data}
        </p>
        {access.downloadsLeft > 0 ? (
          <form method="post" action={`/api/orders/${orderId.data}/download`} className="flex flex-col gap-2">
            <input type="hidden" name="t" value={token.data} />
            <input type="hidden" name="lang" value={lang} />
            <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-free px-4 font-bold text-white">
              <Download aria-hidden size={18} />
              {t(lang, "download")}
            </button>
            <p className="text-xs text-ink-2">{tf(lang, "downloadsLeft", { n: access.downloadsLeft })}</p>
          </form>
        ) : (
          <p role="alert" className="text-sm text-margin">
            {tf(lang, "downloadLimitReached", { email: siteConfig.contactEmail })}
          </p>
        )}
        <Link href={`/${lang}/resend-link`} className="text-sm underline">
          {t(lang, "lostLink")}
        </Link>
      </div>
    </PageShell>
  );
}

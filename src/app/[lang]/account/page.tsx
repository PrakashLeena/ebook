import { Download } from "lucide-react";
import { Types } from "mongoose";
import type { Metadata } from "next";

import { LogoutButton } from "@/components/admin/LogoutButton";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { Badge } from "@/components/ui/Badge";
import { requireUserPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { formatPrice } from "@/lib/format";
import { t, tf } from "@/lib/i18n/ui";
import { effectiveStatus } from "@/lib/payments/expiry";

import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "myPurchases"), robots: { index: false, follow: false } };
}

/** "/[lang]/account" — My purchases with downloads left, recent orders, logout. */
export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const lang = langParam((await params).lang);
  const user = await requireUserPage(lang, `/${lang}/account`);
  await connectDb();
  const userId = new Types.ObjectId(user.id);

  const [ents, orders] = await Promise.all([
    Entitlement.find({ userId }).sort({ createdAt: -1 }).lean(),
    Order.find({ userId }, { orderId: 1, status: 1, expiresAt: 1, amountCents: 1, createdAt: 1, items: 1 }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);
  const resources = await Resource.find({ _id: trusted({ $in: ents.map((e) => e.resourceId) }) }, { title: 1, customTitle: 1, maxDownloadsPerPurchase: 1 }).lean();
  const byId = new Map(resources.map((r) => [String(r._id), r]));
  const date = (d: Date) => new Date(d).toLocaleDateString(`${lang}-LK`, { timeZone: "Asia/Colombo", dateStyle: "medium" });

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs("/account")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "myPurchases"), href: `/${lang}/account` },
      ]}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[22px] font-extrabold">{t(lang, "myPurchases")}</h1>
        <span className="flex items-center gap-2 text-xs text-ink-2">
          {tf(lang, "loggedInAs", { email: user.email })}
          <span className="rounded-lg bg-ink text-white">
            <LogoutButton label={t(lang, "logout")} redirectTo={`/${lang}`} />
          </span>
        </span>
      </div>

      {ents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-card px-4 py-8 text-center text-ink-2">{t(lang, "noPurchasesYet")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ents.map((e) => {
            const r = byId.get(String(e.resourceId));
            if (!r) return null;
            const title = r.customTitle?.[lang] || r.title[lang] || r.title.en;
            const left = Math.max(0, r.maxDownloadsPerPurchase - e.downloadsUsed);
            return (
              <li key={String(e._id)} className="flex min-h-[60px] items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5" data-resource={String(e.resourceId)}>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-snug font-semibold">{title}</p>
                  <p className="text-xs text-ink-2">
                    {e.revoked ? t(lang, "accessRemoved") : tf(lang, "downloadsLeft", { n: left })} · {date(e.createdAt)}
                  </p>
                </div>
                {!e.revoked && left > 0 ? (
                  <a
                    href={`/api/download/${String(e.resourceId)}?lang=${lang}`}
                    rel="nofollow"
                    aria-label={`${t(lang, "download")}: ${title}`}
                    className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-free text-white"
                  >
                    <Download aria-hidden size={18} />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {orders.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-2 text-[13px] font-extrabold tracking-wide text-ink-2 uppercase">{t(lang, "orderLabel")}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {orders.map((o) => ({ ...o, status: effectiveStatus(o) })).map((o) => (
              <li key={o.orderId} className="flex flex-wrap items-center gap-2" data-order={o.orderId}>
                <code className="text-xs">{o.orderId}</code>
                <Badge kind={o.status === "PAID" ? "free" : "paid"}>{o.status}</Badge>
                <span>{formatPrice(o.amountCents, lang)}</span>
                <span className="text-xs text-ink-2">{date(o.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}

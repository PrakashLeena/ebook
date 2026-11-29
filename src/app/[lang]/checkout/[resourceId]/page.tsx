import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { CheckoutForm } from "@/components/store/CheckoutForm";
import { Badge } from "@/components/ui/Badge";
import { requireUserPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Resource } from "@/lib/db/models";
import { formatPrice } from "@/lib/format";
import { t, tf } from "@/lib/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { objectId } from "@/lib/validation/common";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/checkout/[resourceId]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "checkoutTitle"), robots: { index: false, follow: false } };
}

/** "/[lang]/checkout/[resourceId]" — login required; summary + Turnstile + "Pay Rs. X with PayHere". */
export default async function CheckoutPage({ params }: PageProps<"/[lang]/checkout/[resourceId]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const id = objectId.safeParse(p.resourceId);
  if (!id.success) notFound();
  const user = await requireUserPage(lang, `/${lang}/checkout/${id.data}`);

  await connectDb();
  const resource = await Resource.findOne(
    { _id: new Types.ObjectId(id.data), status: "published", isPaid: true },
    { title: 1, customTitle: 1, priceCents: 1, medium: 1 },
  ).lean();
  if (!resource?.priceCents) notFound();
  const owned = await Entitlement.exists({ userId: new Types.ObjectId(user.id), resourceId: resource._id, revoked: false });
  const title = resource.customTitle?.[lang] || resource.title[lang] || resource.title.en;
  const price = formatPrice(resource.priceCents, lang);

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/checkout/${id.data}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "checkoutTitle"), href: `/${lang}/checkout/${id.data}` },
      ]}
    >
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <h1 className="text-[22px] font-extrabold">{t(lang, "checkoutTitle")}</h1>
        <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-card p-3">
          <p className="font-semibold">{title}</p>
          <Badge kind="paid">{price}</Badge>
        </div>
        {owned ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm">{t(lang, "alreadyOwned")}</p>
            <a href={`/api/download/${id.data}?lang=${lang}`} className="flex min-h-12 items-center justify-center rounded-[10px] bg-free px-4 font-bold text-white">
              {t(lang, "download")}
            </a>
          </div>
        ) : (
          <CheckoutForm
            resourceId={id.data}
            lang={lang}
            siteKey={turnstileSiteKey()}
            strings={{
              pay: tf(lang, "payWithPayhere", { price }),
              redirecting: t(lang, "redirectingToPayhere"),
              verifyHuman: t(lang, "verifyHuman"),
              tooManyRequests: t(lang, "tooManyRequests"),
              errorGeneric: t(lang, "errorGeneric"),
              download: t(lang, "download"),
            }}
          />
        )}
        <p className="text-center text-xs text-ink-2">{t(lang, "securedByPayhere")}</p>
      </div>
    </PageShell>
  );
}

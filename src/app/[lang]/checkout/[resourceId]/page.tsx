import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { CheckoutForm } from "@/components/store/CheckoutForm";
import { Badge } from "@/components/ui/Badge";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { formatPrice } from "@/lib/format";
import { t, tf } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { objectId } from "@/lib/validation/common";
import { getSession } from "@/lib/auth/session";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/checkout/[resourceId]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "checkoutTitle"), robots: { index: false, follow: false } };
}

/** "/[lang]/checkout/[resourceId]" — guest checkout (no login): summary + buyer details + Turnstile + "Pay Rs. X with PayHere". */
export default async function CheckoutPage({ params }: PageProps<"/[lang]/checkout/[resourceId]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const session = await getSession();
  if (!session) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/checkout/${p.resourceId}`)}`);
  if (session.user.role !== "STUDENT") redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/checkout/${p.resourceId}`)}`);
  const id = objectId.safeParse(p.resourceId);
  if (!id.success) notFound();

  await connectDb();
  const resource = await Resource.findOne(
    { _id: new Types.ObjectId(id.data), status: "published", isPaid: true },
    { title: 1, customTitle: 1, priceCents: 1, medium: 1 },
  ).lean();
  if (!resource?.priceCents) notFound();
  const title = resource.customTitle?.[lang] || resource.title[lang] || resource.title.en;
  const price = formatPrice(resource.priceCents, lang);

  return (
    <PageShell
      paymentBanner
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
        <CheckoutForm
          resourceId={id.data}
          lang={lang}
          profile={{
            firstName: session.user.name.trim().split(/\s+/)[0] ?? "",
            lastName: session.user.name.trim().split(/\s+/).slice(1).join(" "),
            email: session.user.email,
            phone: (session.user as typeof session.user & { phone?: string }).phone ?? "",
          }}
          siteKey={turnstileSiteKey()}
          strings={{
            pay: tf(lang, "payWithPayhere", { price }),
            redirecting: t(lang, "redirectingToPayhere"),
            verifyHuman: t(lang, "verifyHuman"),
            tooManyRequests: t(lang, "tooManyRequests"),
            errorGeneric: t(lang, "errorGeneric"),
            checkDetails: t(lang, "checkDetails"),
            firstName: t(lang, "firstNameLabel"),
            lastName: t(lang, "lastNameLabel"),
            email: t(lang, "emailLabel"),
            phone: t(lang, "phoneLabel"),
            hint: t(lang, "checkoutHint"),
          }}
        />
        <p className="text-center text-xs text-ink-2">{t(lang, "securedByPayhere")}</p>
      </div>
    </PageShell>
  );
}

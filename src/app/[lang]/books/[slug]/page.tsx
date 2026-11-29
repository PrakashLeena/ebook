import { BookOpenText, Check } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { EntitlementsProvider, PaidAction } from "@/components/resources/Entitlements";
import { Badge } from "@/components/ui/Badge";
import { getStoreItem } from "@/lib/db/queries/store";
import { publicEnv } from "@/lib/env";
import { formatBytes, formatPrice } from "@/lib/format";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { rowStrings } from "@/lib/i18n/strings";
import { LANG_NATIVE_NAME, pageCount, t, tf } from "@/lib/i18n/ui";
import { publicObjectUrl } from "@/lib/r2/keys";

import { langParam, slugParam } from "../../params";

type Props = PageProps<"/[lang]/books/[slug]">;

export const revalidate = 3600;
export const generateStaticParams = () => []; // rendered on first visit, then ISR

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const item = await getStoreItem(lang, slugParam(p.slug));
  if (!item) notFound();
  return { lang, item };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, item } = await load(props);
  return { title: item.title[lang] };
}

/** "/[lang]/books/[slug]" — cover, title, price, Buy with PayHere, what you get, refund note. */
export default async function BookPage(props: Props) {
  const { lang, item } = await load(props);
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  const cover = item.coverKey && base ? publicObjectUrl(base, item.coverKey) : undefined;
  const strings = rowStrings(lang);

  return (
    <PageShell
      lang={lang}
      // A book exists in one medium; other languages go to their store.
      langPaths={Object.fromEntries(LANGS.map((l) => [l, l === lang ? `/${l}/books/${item.slug}` : `/${l}/books`])) as Record<Lang, string>}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "storeLink"), href: `/${lang}/books` },
        { label: item.title[lang], href: `/${lang}/books/${item.slug}` },
      ]}
    >
      <EntitlementsProvider paidIds={[item.id]}>
        <article className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <div className="relative mx-auto aspect-[3/4] w-40 overflow-hidden rounded-xl border border-line bg-al-tint sm:w-full">
            {cover ? (
              <Image src={cover} alt="" fill sizes="200px" className="object-cover" priority />
            ) : (
              <div className="grid h-full place-items-center text-ink-2">
                <BookOpenText aria-hidden size={48} />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <h1 className="text-[22px] leading-snug font-extrabold">{item.title[lang]}</h1>
            {item.description?.[lang] ? <p className="text-[15px] leading-relaxed">{item.description[lang]}</p> : null}
            <p className="text-sm text-ink-2">
              {[item.subjectName[lang], item.pages ? pageCount(lang, item.pages) : null, formatBytes(item.sizeBytes), `${t(lang, "mediumLabel")}: ${LANG_NATIVE_NAME[lang]}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Badge kind="paid">{formatPrice(item.priceCents, lang)}</Badge>
              <PaidAction id={item.id} label={item.title[lang]} lang={lang} strings={{ ...strings, buy: t(lang, "buyWithPayhere") }} />
            </div>
            <section className="rounded-xl border border-line bg-card p-3">
              <h2 className="mb-2 text-sm font-bold">{t(lang, "whatYouGet")}</h2>
              <ul className="flex flex-col gap-1.5 text-sm">
                {[t(lang, "getWatermarked"), tf(lang, "getDownloads", { n: item.maxDownloads }), t(lang, "getLifetime")].map((line) => (
                  <li key={line} className="flex gap-2">
                    <Check aria-hidden size={16} className="mt-0.5 shrink-0 text-free" />
                    {line}
                  </li>
                ))}
              </ul>
            </section>
            <p className="text-xs text-ink-2">
              {t(lang, "refundNote")}{" "}
              <Link className="underline" href={`/${lang}/refund-policy`}>
                {t(lang, "refundTitle")}
              </Link>
            </p>
            <p className="text-xs text-ink-2">{t(lang, "securedByPayhere")}</p>
          </div>
        </article>
      </EntitlementsProvider>
    </PageShell>
  );
}

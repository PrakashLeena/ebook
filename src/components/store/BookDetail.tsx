import "server-only";

import { BadgeCheck, BookOpenText, MonitorSmartphone, RotateCcw, Stamp } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { PageShell } from "@/components/nav/PageShell";
import { BookCover } from "@/components/resources/PaperCover";
import { ResourceSummary } from "@/components/resources/ResourcePage";
import type { ResourcePageData } from "@/components/resources/resourcePageData";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuyOrOpen } from "@/components/store/BuyOrOpen";
import { ScrollRow } from "@/components/ui/ScrollRow";
import { siteConfig } from "@/config/site";
import { getStore } from "@/lib/db/queries/store";
import { publicEnv } from "@/lib/env.public";
import { formatPrice } from "@/lib/format";
import { publicObjectUrl } from "@/lib/r2/keys";
import { book } from "@/lib/seo/jsonld";
import { displayTitle } from "@/lib/seo/resource";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { pageCount, t, tf } from "@/shared/i18n/ui";
import { resourceUrl } from "@/shared/urls";

const RELATED_MAX = 8;

/** Real cover (or PDF thumbnail) when there is one; otherwise the text cover is drawn. */
function coverImage(d: ResourcePageData) {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (!base) return undefined;
  if (d.r.coverKey) return { src: publicObjectUrl(base, d.r.coverKey), width: 600, height: 800 };
  if (d.r.thumbKey && d.r.thumbWidth && d.r.thumbHeight) return { src: publicObjectUrl(base, d.r.thumbKey), width: d.r.thumbWidth, height: d.r.thumbHeight };
  return undefined;
}

/**
 * "/[lang]/books/[slug]" (docs/11 §4.2). Desktop: cover (≤ 320px) | title, chips, price, Buy,
 * "What you get", description. Mobile: cover (≤ 220px) centred, details below and a sticky bottom
 * bar with price + Buy. Related books (same subject first, then same level) close the page.
 */
export async function BookDetail({ data: d }: { data: ResourcePageData }) {
  const { r, names, rel, lang } = d;
  const title = displayTitle(r, lang);
  const image = coverImage(d);
  const subjectName = names.subject.names[lang];
  const mediumLabel = MEDIUM_LABEL[r.medium][lang];
  const price = r.priceCents ? formatPrice(r.priceCents, lang) : "";

  const chips = [
    r.level === "grade" && r.grade != null ? GRADE_LABEL(r.grade)[lang] : LEVEL_SHORT[r.level][lang],
    subjectName,
    mediumLabel,
    r.pages ? pageCount(lang, r.pages) : undefined,
  ].filter(Boolean) as string[];

  const store = await getStore(lang);
  const related = store
    .filter((i) => i.id !== r.id && (i.subjectId === r.subjectId || i.level === r.level))
    .sort((a, b) => Number(b.subjectId === r.subjectId) - Number(a.subjectId === r.subjectId))
    .slice(0, RELATED_MAX);

  const langPaths = Object.fromEntries(
    LANGS.map((l) => {
      if (l === lang) return [l, d.path];
      const other = rel.otherMediums.find((o) => o.medium === l);
      return [l, other ? resourceUrl({ ...other.item, medium: l }) : `/${l}/books`];
    }),
  ) as Record<Lang, string>;

  const gets = [
    { icon: MonitorSmartphone, text: t(lang, "getReadWebApp") },
    { icon: Stamp, text: t(lang, "getWatermarkedToYou") },
    { icon: BadgeCheck, text: t(lang, "getTwoDevices") },
  ];

  // Buy for everyone; "Open in Library" once the signed-in student's library lists this book.
  const buyButton = (className: string) => (
    <BuyOrOpen
      lang={lang}
      id={r.id}
      buyLabel={t(lang, "buy")}
      openLabel={t(lang, "openInLibrary")}
      className={`flex items-center justify-center gap-2 rounded-xl px-4 font-bold ${className}`}
    />
  );

  return (
    <PageShell wide lang={lang} langPaths={langPaths} crumbs={d.crumbs} crumbsEndAtParent paymentBanner>
      {r.priceCents ? (
        <JsonLd
          data={book(siteConfig.url, {
            name: title,
            path: d.path,
            lang,
            pages: r.pages,
            image: image?.src,
            priceCents: r.priceCents,
            description: r.description?.[lang],
          })}
        />
      ) : null}

      <article className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10">
        <div className="mx-auto w-full max-w-[220px] lg:max-w-[320px]">
          {image ? (
            <div className="card overflow-hidden rounded-xl p-2">
              <Image
                src={image.src}
                alt={tf(lang, "previewAlt", { title })}
                width={image.width}
                height={image.height}
                unoptimized
                priority
                sizes="(min-width: 1024px) 320px, 220px"
                className="h-auto w-full rounded-lg"
              />
            </div>
          ) : (
            <BookCover subject={subjectName} title={title} medium={mediumLabel.toUpperCase()} ribbon={t(lang, "bookRibbon")} lang={lang} />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="text-[21px] leading-snug font-extrabold text-balance wrap-anywhere sm:text-[26px]">{title}</h1>
          <ResourceSummary data={d} />
          <ul className="flex flex-wrap gap-1.5" aria-label={t(lang, "aboutPaper")}>
            {chips.map((c) => (
              <li key={c} className="rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-semibold text-ink-2">
                {c}
              </li>
            ))}
          </ul>
          {price ? <p className="text-[26px] leading-none font-extrabold text-ink tabular-nums">{price}</p> : null}
          {buyButton("hidden min-h-13 w-full max-w-sm text-[15px] lg:flex")}

          <section className="card rounded-xl p-3.5">
            <h2 className="mb-2 text-sm font-bold">{t(lang, "whatYouGet")}</h2>
            <ul className="flex flex-col gap-2 text-sm leading-snug">
              {gets.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5">
                  <Icon aria-hidden size={17} className="mt-0.5 shrink-0 text-free" />
                  <span className="min-w-0">{text}</span>
                </li>
              ))}
              <li className="flex items-start gap-2.5">
                <RotateCcw aria-hidden size={17} className="mt-0.5 shrink-0 text-free" />
                <Link href={`/${lang}/refund-policy`} className="min-w-0 underline underline-offset-2">
                  {t(lang, "getRefund")}
                </Link>
              </li>
            </ul>
          </section>

          {r.description?.[lang] ? <p className="text-sm leading-relaxed whitespace-pre-line">{r.description[lang]}</p> : null}
        </div>
      </article>

      {related.length > 0 ? (
        <section aria-labelledby="related-books" className="mx-auto mt-8 max-w-5xl">
          <h2 id="related-books" className="mb-2.5 text-base font-bold">
            {t(lang, "relatedBooks")}
          </h2>
          <ScrollRow as="nav" aria-labelledby="related-books" className="-mx-4 flex gap-3 px-4 pb-1">
            {related.map((i) => (
              <Link
                key={i.id}
                href={resourceUrl({ slug: i.slug, medium: lang, isPaid: true })}
                className="card book-card card-lift flex w-[148px] shrink-0 flex-col gap-1.5 rounded-xl p-2"
              >
                {i.coverKey && publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL ? (
                  <span className="relative block aspect-[3/4] overflow-hidden rounded-[0.7rem] bg-al-tint">
                    <Image src={publicObjectUrl(publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL, i.coverKey)} alt="" fill sizes="148px" className="object-cover" />
                  </span>
                ) : (
                  <BookCover subject={i.subjectName[lang]} title={i.title[lang]} medium={mediumLabel.toUpperCase()} ribbon={t(lang, "bookRibbon")} lang={lang} />
                )}
                <span title={i.title[lang]} className="line-clamp-2 text-[13px] leading-snug font-semibold wrap-anywhere">
                  {i.title[lang]}
                </span>
                <span className="text-[13px] font-extrabold tabular-nums">{formatPrice(i.priceCents, lang)}</span>
              </Link>
            ))}
          </ScrollRow>
        </section>
      ) : null}

      {/* Phones: price + Buy always in reach. The spacer keeps the footer clear of the bar. */}
      <div aria-hidden className="h-16 lg:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            <BookOpenText aria-hidden size={18} className="shrink-0 text-ink-2" />
            <span className="text-lg font-extrabold tabular-nums">{price}</span>
          </span>
          {buyButton("min-h-12 min-w-36 text-[15px]")}
        </div>
      </div>
    </PageShell>
  );
}

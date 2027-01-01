import "server-only";

import { ArrowLeft, Check, ListChecks, ShoppingCart } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { PageShell } from "@/components/nav/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { publicEnv } from "@/lib/env.public";
import { formatPrice } from "@/lib/format";
import {
  GRADE_LABEL,
  LEVEL_SHORT,
  MEDIUM_LABEL,
  PART,
} from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { packageStatusStrings, rowStrings } from "@/lib/i18n/strings";
import { LANG_NATIVE_NAME, t, tf } from "@/shared/i18n/ui";
import { publicObjectUrl } from "@/lib/r2/keys";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { book, learningResource, learningResourceType } from "@/lib/seo/jsonld";
import {
  aboutSentences,
  displayTitle,
  fileFacts,
  HREFLANG,
  OG_LOCALE,
  resourceDescription,
  resourceHreflang,
  resourceTitle,
} from "@/lib/seo/resource";
import { absoluteUrl, resourceUrl } from "@/shared/urls";

import { DownloadButton } from "./DownloadButton";
import { PaperCover } from "./PaperCover";
import { PagePreview } from "./PagePreview";
import { PdfViewer } from "./PdfViewer";
import type { ResourcePageData } from "./resourcePageData";
import { YearZipButton } from "./YearZipButton";

/** Real book cover first; retain the thumbnail and level-image fallbacks for existing items. */
export function bookPreviewImage(d: ResourcePageData) {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (d.r.coverKey && base) {
    return {
      src: publicObjectUrl(base, d.r.coverKey),
      width: 600,
      height: 800,
      isCover: true,
    };
  }
  if (d.r.thumbKey && base && d.r.thumbWidth && d.r.thumbHeight) {
    return {
      src: publicObjectUrl(base, d.r.thumbKey),
      width: d.r.thumbWidth,
      height: d.r.thumbHeight,
      isCover: true,
    };
  }
  return {
    src: `/images/levels/${d.r.level}-400.webp`,
    width: 400,
    height: 225,
    isCover: false,
  };
}

/** Same paper in another medium (same category: an elaboration's equivalents are elaborations). */
const otherPath = (
  item: { slug: string; isPaid: boolean },
  medium: Lang,
  elaboration = false,
) => resourceUrl({ ...item, medium, elaboration });

/** Public file facts in the page language and the corresponding Tamil or English summary. */
export function ResourceSummary({ data: { lang, r, names, rel } }: { data: ResourcePageData }) {
  const second = lang === "ta" ? "en" : "ta";
  return <p className="text-sm leading-relaxed text-ink-2">
    {resourceDescription(r, names, rel, lang)}
    {lang !== "si" && <span className="block" lang={second}>{resourceDescription(r, names, rel, second)}</span>}
  </p>;
}

export function resourceMetadata(
  d: ResourcePageData,
  opts: { elaboration?: boolean } = {},
): Metadata {
  const { r, names, rel, lang } = d;
  const { title, withSiteName } = resourceTitle(
    r,
    names,
    lang,
    siteConfig.name,
  );
  const description = resourceDescription(r, names, rel, lang, { practice: !!d.practiceHref, elaboration: !!d.elaborationHref });
  const image = r.isPaid || opts.elaboration ? bookPreviewImage(d) : undefined;
  const imageUrl = image
    ? image.src.startsWith("http")
      ? image.src
      : absoluteUrl(siteConfig.url, image.src)
    : absoluteUrl(siteConfig.url, `${d.path}/opengraph-image`);
  return {
    title: withSiteName ? title : { absolute: title },
    keywords: [title, ...(["en", "ta"] as const).map((l) =>
      [r.year, names.subject.names[l], names.category.singular[l], MEDIUM_LABEL[r.medium][l],
        opts.elaboration && (r.format === "html-video" || r.format === "mp4") ? t(l, "elabVideo") : ""].filter(Boolean).join(" "))],
    description,
    alternates: {
      canonical: d.path,
      languages: resourceHreflang(
        d.path,
        r.medium,
        rel.otherMediums.map((o) => ({
          medium: o.medium,
          path: otherPath(o.item, o.medium, opts.elaboration),
        })),
      ),
    },
    openGraph: {
      type: "website",
      title,
      description,
      url: d.path,
      siteName: siteConfig.name,
      locale: OG_LOCALE[lang],
      images: [
        {
          url: imageUrl,
          width: image?.width ?? 1200,
          height: image?.height ?? 630,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
    robots: { index: true, follow: true },
  };
}

/**
 * The paper is the first thing on screen (docs/09 §B3): H1, fact chips and the Download / Buy
 * button fit above the fold on 360×640; preview, related papers and facts follow.
 */
export function ResourcePage({ data: d }: { data: ResourcePageData }) {
  const { r, names, rel, lang } = d;
  const title = displayTitle(r, lang);
  const image = r.isPaid ? bookPreviewImage(d) : undefined;
  const strings = rowStrings(lang);
  const subjectName = names.subject.names[lang];
  const categoryName = names.category.names[lang];

  const chips = [
    r.year != null ? String(r.year) : undefined,
    r.level === "grade" && r.grade != null
      ? GRADE_LABEL(r.grade)[lang]
      : LEVEL_SHORT[r.level][lang],
    subjectName,
    r.part === "full" ? names.category.singular[lang] : PART[r.part][lang],
    MEDIUM_LABEL[r.medium][lang],
    names.source
      ? (names.source.shortNames ?? names.source.names)[lang]
      : undefined,
  ].filter(Boolean) as string[];

  const jsonLd = [
    r.isPaid && r.priceCents
      ? book(siteConfig.url, {
          name: title,
          path: d.path,
          lang,
          pages: r.pages,
          image: image?.isCover ? image.src : undefined,
          priceCents: r.priceCents,
          description: r.description?.[lang],
        })
      : learningResource(siteConfig.url, {
          name: title,
          path: d.path,
          lang,
          level: r.level,
          resourceType: learningResourceType(names.category.slug, r.part),
          subject: names.subject.names.en,
          datePublished: r.publishedAt,
          dateModified: r.updatedAt,
          pages: r.pages,
          image: image ? image.src : undefined,
        }),
  ]; // BreadcrumbList comes from <PageShell> (same crumbs as shown)

  // Language switch: the same paper in that medium if it exists, else that language's subject list.
  const langPaths = Object.fromEntries(
    LANGS.map((l) => {
      if (l === lang) return [l, d.path];
      const other = rel.otherMediums.find((o) => o.medium === l);
      return [l, other ? otherPath(other.item, l) : `/${l}`];
    }),
  ) as Record<Lang, string>;

  const freeSiblings = rel.siblings.filter((s) => !s.isPaid);
  const cover = (
    <PaperCover
      subject={subjectName}
      year={r.year}
      type={r.part === "full" ? categoryName : PART[r.part][lang]}
      medium={MEDIUM_LABEL[r.medium][lang].toUpperCase()}
      lang={lang}
      variant={
        r.part === "marking-scheme" || r.part === "answers" ? "answer" : "paper"
      }
    />
  );
  const showZip = !r.isPaid && r.year != null && freeSiblings.length > 0;

  return (
    <PageShell
      lang={lang}
      langPaths={langPaths}
      crumbs={d.crumbs}
      crumbsEndAtParent
      paymentBanner={r.isPaid}
    >
      <JsonLd data={jsonLd} />
      <article className="flex flex-col gap-3">
        <h1 className="text-[21px] leading-snug font-extrabold text-balance sm:text-2xl">
          {title}
        </h1>
        <ResourceSummary data={d} />
        <ul
          className="flex flex-wrap gap-1.5"
          aria-label={t(lang, "aboutPaper")}
        >
          {chips.map((c) => (
            <li
              key={c}
              className="rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-semibold text-ink-2"
            >
              {c}
            </li>
          ))}
        </ul>

        {r.isPaid && r.priceCents ? (
          <div className="flex flex-col gap-1.5">
            <a
              href={`/${lang}/checkout/${r.id}`}
              rel="nofollow"
              className="btn-primary flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-paid px-4 py-3 text-[15px] font-bold hover:bg-paid"
            >
              <ShoppingCart aria-hidden size={20} />
              {tf(lang, "buyFor", { price: formatPrice(r.priceCents, lang) })}
            </a>
            <p className="text-center text-xs text-ink-2">
              {tf(lang, "watermarkedNote", { n: r.maxDownloads })}
            </p>
          </div>
        ) : (
          <DownloadButton
            large
            id={r.id}
            href={r.directUrl}
            label={title}
            size={fileFacts(r, lang)}
            strings={strings}
            text={`${t(lang, "downloadPdf")} — ${t(lang, "free")} · ${fileFacts(r, lang)}`}
          />
        )}

        {d.practiceHref ? (
          /* docs/18 S5: the same paper as a timed MCQ test, marked on the server. */
          <Link
            href={d.practiceHref}
            prefetch={false}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-[15px] font-bold text-ink hover:bg-paper"
          >
            <ListChecks aria-hidden size={20} />
            {t(lang, "practiceThisPaper")}
          </Link>
        ) : null}

        {showZip ? (
          <YearZipButton
            subjectId={r.subjectId}
            categoryId={r.categoryId}
            medium={r.medium}
            year={r.year!}
            siteKey={turnstileSiteKey()}
            strings={{
              ...packageStatusStrings(lang),
              label: tf(lang, "downloadAllParts", { year: r.year! }),
            }}
          />
        ) : null}

        <hr className="my-1 border-line" />

        {r.isPaid && image ? (
          <div className="card relative mx-auto block w-full max-w-sm overflow-hidden rounded-xl p-2">
            <Image
              src={image.src}
              alt={tf(lang, "previewAlt", { title })}
              width={image.width}
              height={image.height}
              unoptimized
              sizes="(max-width: 640px) 92vw, 384px"
              className="h-auto w-full"
            />
            <span className="absolute top-3 right-3 rounded-full bg-paid px-2.5 py-0.5 text-xs font-bold text-white shadow">
              {t(lang, "preview")}
            </span>
          </div>
        ) : r.previewUrl ? (
          <>
            {/* docs/18 S3: the paper itself, then Download again right below it.
                docs/19 T5: page images when rendered (instant); pdf.js only as the fallback. */}
            {r.previews ? (
              <PagePreview
                pages={r.previews.pages}
                title={title}
                resourceId={r.id}
                downloadHref={r.directUrl ?? `/api/download/${r.id}`}
                sizeLabel={fileFacts(r, lang)}
                strings={{
                  previewOf: t(lang, "previewOf"),
                  pageOf: t(lang, "previewPageOf"),
                  zoomIn: t(lang, "zoomIn"),
                  zoomOut: t(lang, "zoomOut"),
                  fitWidth: t(lang, "fitWidth"),
                  download: t(lang, "downloadPdf"),
                  close: t(lang, "close"),
                  prev: t(lang, "previousPage"),
                  next: t(lang, "nextPage"),
                }}
              />
            ) : (
              <PdfViewer
                url={r.previewUrl}
                downloadHref={r.directUrl ?? `/api/download/${r.id}`}
                countId={r.directUrl ? r.id : undefined}
                title={title}
                sizeLabel={fileFacts(r, lang)}
                poster={cover}
                strings={{
                  previewOf: t(lang, "previewOf"),
                  pageOf: t(lang, "previewPageOf"),
                  zoomIn: t(lang, "zoomIn"),
                  zoomOut: t(lang, "zoomOut"),
                  fitWidth: t(lang, "fitWidth"),
                  loading: t(lang, "previewLoading"),
                  failed: t(lang, "previewFailed"),
                  download: t(lang, "downloadPdf"),
                }}
              />
            )}
            <DownloadButton
              large
              id={r.id}
              href={r.directUrl}
              label={title}
              size={fileFacts(r, lang)}
              strings={strings}
              text={`${t(lang, "downloadPdf")} — ${t(lang, "free")} · ${fileFacts(r, lang)}`}
            />
          </>
        ) : (
          <div className="mx-auto w-full max-w-sm">{cover}</div>
        )}

        {rel.siblings.length > 0 ? (
          <RelatedLinks
            heading={t(lang, "otherParts")}
            links={rel.siblings.map((s) => ({
              href: otherPath(s, lang),
              label: PART[s.part][lang],
              paid: s.isPaid,
            }))}
          />
        ) : null}

        {rel.otherMediums.length > 0 ? (
          <RelatedLinks
            heading={t(lang, "otherMediums")}
            links={rel.otherMediums.map((o) => ({
              href: otherPath(o.item, o.medium),
              label: LANG_NATIVE_NAME[o.medium],
              hrefLang: HREFLANG[o.medium],
              lang: o.medium,
            }))}
          />
        ) : null}

        {rel.nearbyYears.length > 0 ? (
          <RelatedLinks
            heading={tf(lang, "moreOf", {
              subject: subjectName,
              category: categoryName,
            })}
            links={rel.nearbyYears.map((y) => ({
              href: otherPath(y, lang),
              label: String(y.year),
              paid: y.isPaid,
            }))}
          />
        ) : null}

        <section className="card rounded-xl p-3.5">
          <h2 className="mb-1.5 text-sm font-bold">{t(lang, "aboutPaper")}</h2>
          <ul className="flex flex-col gap-1 text-sm leading-relaxed">
            {aboutSentences(r, names, rel, lang).map((s) => (
              <li key={s} className="flex gap-2">
                <Check
                  aria-hidden
                  size={15}
                  className="mt-1 shrink-0 text-free"
                />
                {s}
              </li>
            ))}
          </ul>
          {r.description?.[lang] ? (
            <p className="mt-2 text-sm leading-relaxed">
              {r.description[lang]}
            </p>
          ) : null}
        </section>

        <Link
          href={d.listHref}
          className="flex items-center gap-1.5 self-start py-2 text-sm font-semibold text-ink hover:underline"
        >
          <ArrowLeft aria-hidden size={16} />
          {tf(lang, "backToList", {
            subject: subjectName,
            category: categoryName,
          })}
        </Link>
      </article>
    </PageShell>
  );
}

function RelatedLinks({
  heading,
  links,
}: {
  heading: string;
  links: {
    href: string;
    label: string;
    paid?: boolean;
    hrefLang?: string;
    lang?: string;
  }[];
}) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-bold">{heading}</h2>
      <ul className="flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              hrefLang={l.hrefLang}
              lang={l.lang}
              className="card row-lift flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold"
            >
              {l.label}
              {l.paid ? (
                <span aria-hidden className="size-1.5 rounded-full bg-paid" />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

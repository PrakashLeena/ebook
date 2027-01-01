import type { Metadata } from "next";
import { FileText, ListChecks, MonitorPlay, NotebookPen, Timer } from "lucide-react";
import Link from "next/link";

import { ElaborationAction } from "@/components/elaborations/ElaborationAction";
import { PageShell } from "@/components/nav/PageShell";
import { PaperCover } from "@/components/resources/PaperCover";
import { bookPreviewImage, resourceMetadata, ResourceSummary } from "@/components/resources/ResourcePage";
import { loadResourcePage } from "@/components/resources/resourcePageData";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { getSubjectResources } from "@/lib/db/queries";
import { formatPrice } from "@/lib/format";
import { learningResource } from "@/lib/seo/jsonld";
import { displayTitle, resourceDescription } from "@/lib/seo/resource";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { mcqCount, minutes, pageCount, t, tf } from "@/shared/i18n/ui";
import { resourceUrl } from "@/shared/urls";

import { langParam, resourceSlugParam } from "../../params";

type Props = PageProps<"/[lang]/elaboration/[slug]">;

/** Public, indexable teaser (docs/14 R2); the content itself only opens in the Library. */
export const revalidate = 86400;
export const generateStaticParams = () => [];

async function load(props: Props) {
  const p = await props.params;
  return loadResourcePage(langParam(p.lang), resourceSlugParam(p.slug), "elaboration");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return resourceMetadata(await load(props), { elaboration: true });
}

const ENCODING = { pdf: "application/pdf", "html-notes": "text/html", "html-video": "text/html", mp4: "video/mp4" } as const;

/**
 * "/[lang]/elaboration/[slug]": title, year · subject · medium, what's inside, Free / price, the
 * past paper it explains, and one action (Sign in to open · Buy · Open) decided after hydration.
 */
export default async function ElaborationTeaserPage(props: Props) {
  const d = await load(props);
  const { r, names, rel, lang } = d;
  const title = displayTitle(r, lang);
  const subjectName = names.subject.names[lang];
  const mediumLabel = MEDIUM_LABEL[r.medium][lang];
  const isVideo = r.format === "html-video" || r.format === "mp4";

  const thumbnail = new URL(bookPreviewImage(d).src, siteConfig.url).href;
  const chips = [
    r.year != null ? String(r.year) : undefined,
    r.level === "grade" && r.grade != null ? GRADE_LABEL(r.grade)[lang] : LEVEL_SHORT[r.level][lang],
    subjectName,
    mediumLabel,
  ].filter(Boolean) as string[];

  const inside = [
    { icon: isVideo ? MonitorPlay : r.format === "html-notes" ? NotebookPen : FileText, text: t(lang, isVideo ? "elabAnimated" : r.format === "html-notes" ? "elabInteractive" : "elabPdfNotes") },
    r.questionCount ? { icon: ListChecks, text: mcqCount(lang, r.questionCount) } : undefined,
    r.durationSec ? { icon: Timer, text: minutes(lang, r.durationSec) } : undefined,
    r.pages && !isVideo ? { icon: FileText, text: pageCount(lang, r.pages) } : undefined,
  ].filter((x): x is NonNullable<typeof x> => x != null);

  const papers = r.relatedPaperIds?.length ? await getSubjectResources(r.subjectId, r.medium) : [];
  const related = (r.relatedPaperIds ?? [])
    .map((id) => papers.find((p) => p.id === id && !p.isPaid))
    .filter((p): p is NonNullable<typeof p> => p != null);

  const langPaths = Object.fromEntries(
    LANGS.map((l) => {
      if (l === lang) return [l, d.path];
      const other = rel.otherMediums.find((o) => o.medium === l);
      return [l, other ? resourceUrl({ ...other.item, medium: l, elaboration: true }) : `/${l}`];
    }),
  ) as Record<Lang, string>;

  const action = (className: string) => (
    <ElaborationAction
      lang={lang}
      id={r.id}
      isPaid={r.isPaid}
      path={d.path}
      labels={{ signIn: t(lang, "elabSignInToOpen"), buy: t(lang, "buy"), open: t(lang, "elabOpen") }}
      className={`flex items-center justify-center gap-2 rounded-xl px-4 font-bold ${className}`}
    />
  );
  const price = r.isPaid && r.priceCents ? formatPrice(r.priceCents, lang) : t(lang, "free");

  return (
    <PageShell wide lang={lang} langPaths={langPaths} crumbs={d.crumbs} crumbsEndAtParent>
      <JsonLd
        data={learningResource(siteConfig.url, {
          name: title,
          path: d.path,
          lang,
          level: r.level,
          resourceType: isVideo ? "Video lesson" : "Study notes",
          subject: names.subject.names.en,
          datePublished: r.publishedAt,
          dateModified: r.updatedAt,
          pages: isVideo ? undefined : r.pages,
          priceCents: r.isPaid ? r.priceCents : undefined,
          encodingFormat: ENCODING[r.format],
        })}
      />
      {isVideo && <JsonLd data={{
        "@context": "https://schema.org", "@type": "VideoObject",
        name: title, description: resourceDescription(r, names, rel, lang),
        url: new URL(d.path, siteConfig.url).href, thumbnailUrl: thumbnail,
        uploadDate: r.publishedAt, inLanguage: lang, isAccessibleForFree: !r.isPaid,
        ...(r.durationSec ? { duration: `PT${r.durationSec}S` } : {}),
      }} />}
      <article className="mx-auto grid max-w-4xl gap-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-8">
        <div className="mx-auto w-full max-w-[180px] sm:max-w-[200px]">
          <PaperCover
            subject={subjectName}
            year={r.year}
            type={t(lang, isVideo ? "elabVideo" : "elabNotes")}
            medium={mediumLabel.toUpperCase()}
            lang={lang}
            variant="answer"
          />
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
          <p className={`text-[24px] leading-none font-extrabold tabular-nums ${r.isPaid ? "text-ink" : "text-free"}`}>{price}</p>
          {action("min-h-13 w-full max-w-sm text-[15px]")}
          <p className="text-sm text-ink-2">{t(lang, r.isPaid ? "elabPaidNote" : "elabFreeNote")}</p>

          <section className="card rounded-xl p-3.5">
            <h2 className="mb-2 text-sm font-bold">{t(lang, "elabWhatsInside")}</h2>
            <ul className="flex flex-col gap-2 text-sm leading-snug">
              {inside.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5">
                  <Icon aria-hidden size={17} className="mt-0.5 shrink-0 text-free" />
                  <span className="min-w-0">{text}</span>
                </li>
              ))}
            </ul>
          </section>

          {r.description?.[lang] ? <p className="text-sm leading-relaxed whitespace-pre-line">{r.description[lang]}</p> : null}

          {related.length > 0 ? (
            <section className="card rounded-xl p-3.5">
              <h2 className="mb-2 text-sm font-bold">{t(lang, "elabExplains")}</h2>
              <ul className="flex flex-col gap-1.5 text-sm">
                {related.map((p) => (
                  <li key={p.id}>
                    <Link href={resourceUrl({ slug: p.slug, medium: lang, isPaid: false })} className="font-semibold underline underline-offset-2 wrap-anywhere">
                      {p.customTitle?.[lang] || p.title[lang]}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <Link href={d.listHref} className="text-sm font-semibold text-ink-2 underline underline-offset-2">
            {tf(lang, "elabAllFor", { subject: subjectName })}
          </Link>
        </div>
      </article>
    </PageShell>
  );
}

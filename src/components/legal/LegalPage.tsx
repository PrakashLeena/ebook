import type { Metadata } from "next";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { LEGAL_IS_DRAFT, LEGAL_LAST_UPDATED, type LegalDoc } from "@/content/legal";
import type { Lang } from "@/shared/i18n/locales";
import { allLangPaths, pageMetadata } from "@/lib/seo/pageMeta";
import { t, tf, type UiKey } from "@/shared/i18n/ui";

export type LegalSlug = "terms" | "privacy" | "refund-policy";

/** Public, indexable (canonical + hreflang + index,follow); same path in every language. */
export function legalMetadata(lang: Lang, slug: LegalSlug, titleKey: UiKey): Metadata {
  const title = t(lang, titleKey);
  return pageMetadata({
    lang,
    title,
    description: tf(lang, "legalDesc", { title }),
    path: `/${lang}/${slug}`,
    langPaths: allLangPaths(`/${slug}`),
  });
}

/** Terms / Privacy / Refund: localized title + English body (see src/content/legal.ts). */
export function LegalPage({ lang, slug, titleKey, doc }: { lang: Lang; slug: LegalSlug; titleKey: UiKey; doc: LegalDoc }) {
  const title = t(lang, titleKey);
  const englishOnly = t(lang, "legalEnglishOnly");
  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/${slug}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: title, href: `/${lang}/${slug}` },
      ]}
    >
      <article className="mx-auto max-w-2xl">
        <h1 className="mb-1 text-[22px] font-extrabold">{title}</h1>
        <p className="mb-4 text-xs text-ink-2">
          {t(lang, "lastUpdated")}: {LEGAL_LAST_UPDATED}
        </p>
        {LEGAL_IS_DRAFT ? (
          <p lang="en" className="mb-4 rounded-[10px] border-2 border-dashed border-margin px-3 py-2 text-sm font-bold text-margin">
            DRAFT — review before launch. Placeholders in [brackets] must be completed.
          </p>
        ) : null}
        {englishOnly ? <p className="mb-4 rounded-[10px] bg-al-tint px-3 py-2 text-sm">{englishOnly}</p> : null}
        <div lang="en" className="flex flex-col gap-5">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="mb-1.5 text-base font-bold">{s.heading}</h2>
              {s.paragraphs.map((p) => (
                <p key={p.slice(0, 40)} className="mb-2 text-[15px] leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </PageShell>
  );
}

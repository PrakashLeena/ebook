import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ElaborationsSection } from "@/components/elaborations/ElaborationsSection";
import { PageShell } from "@/components/nav/PageShell";
import { findCatalogSubject, getCatalog, getSubjectResources, inMedium } from "@/lib/db/queries";
import { type AppUser, requireStudentPage } from "@/lib/auth/session";
import { getSubjectPracticeSets } from "@/lib/db/queries/practice";
import { loadElabSection } from "@/lib/elaborations/section-data";
import { WithProfileAside } from "@/components/account/ProfileAside";
import { sectionPath, sectionQuery } from "@/lib/elaborations/section";
import { LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { langParam, slugParam } from "../../../params";

type Props = PageProps<"/[lang]/ol/[subject]/elaborations">;

// Per student (sign-in gate, owned / saved state): never cached; the list is noindex (docs/14 R2).
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = langParam((await props.params).lang);
  return { title: t(lang, "sectionElaborations"), robots: { index: false, follow: true } };
}

/** "/[lang]/ol/[subject]/elaborations" — the subject's Elaborations section (docs/14 R1). */
export default async function OlElaborationsPage(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "ol", slugParam(p.subject));
  if (!subject || !inMedium(subject, lang)) notFound();

  const basePath = `/${lang}/ol/${subject.slug}`;
  const sectionHref = `${basePath}/elaborations`;
  const { type, year } = sectionQuery(await props.searchParams);
  // docs/14 R2: signed-out visitors never see the list — straight to Sign in / Sign up.
  const resources = getSubjectResources(subject.id, lang); // public, cached — started before the session check
  const session = await requireStudentPage(lang, sectionPath(sectionHref, { type, year }));
  const { elaborations, papers, access, profile } = await loadElabSection("ol-elab", session.user as AppUser, catalog, resources);
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}/ol/${subject.slug}/elaborations` : `/${l}/ol`]),
  ) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.ol[lang], href: `/${lang}/ol` },
        { label: subject.names[lang], href: basePath },
        { label: t(lang, "sectionElaborations"), href: sectionHref },
      ]}
    >
      <WithProfileAside lang={lang} profile={profile}>
        <ElaborationsSection
          lang={lang}
          catalog={catalog}
          title={subject.names[lang]}
          subjectName={subject.names[lang]}
          papersHref={basePath}
          practiceHref={(await getSubjectPracticeSets(subject.id, lang)).length > 0 ? `${basePath}/practice` : undefined}
          sectionHref={sectionHref}
          items={elaborations}
          papers={papers}
          access={access}
          type={type}
          year={year}
        />
      </WithProfileAside>
    </PageShell>
  );
}

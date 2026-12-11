import type { Metadata } from "next";

import { WithProfileAside } from "@/components/account/ProfileAside";
import { ElaborationsHub } from "@/components/elaborations/ElaborationsHub";
import { PageShell } from "@/components/nav/PageShell";
import { type AppUser, requireStudentPage } from "@/lib/auth/session";
import { getCatalog, getCategoryResources } from "@/lib/db/queries";
import type { HubItem } from "@/lib/db/queries/resources";
import { elabAccess } from "@/lib/elaborations/access";
import { sectionPath, sectionQuery } from "@/lib/elaborations/section";
import { profileView } from "@/lib/library/profile";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { langParam } from "../params";

type Props = PageProps<"/[lang]/elaborations">;

// Per student (sign-in gate, owned / saved state): never cached, noindex like the subject sections.
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = langParam((await props.params).lang);
  return { title: t(lang, "sectionElaborations"), robots: { index: false, follow: true } };
}

/** "/[lang]/elaborations?type=notes|video" — the medium-wide Elaborations hub (docs/16 N2). */
export default async function ElaborationsHubPage(props: Props) {
  const lang = langParam((await props.params).lang);
  const { type, explicitType } = sectionQuery(await props.searchParams);
  const catalog = await getCatalog();
  const categoryId = catalog.categories.find((c) => c.slug === "elaborations")?.id;
  // Public, cached list — started before the session check (docs/16 F3 pattern).
  const itemsPromise: Promise<HubItem[]> = categoryId ? getCategoryResources(categoryId, lang) : Promise.resolve([]);
  const base = `/${lang}/elaborations`;
  const session = await requireStudentPage(lang, sectionPath(base, { type, explicitType }));
  const user = session.user as AppUser;
  const [{ items, access }, profile] = await Promise.all([
    itemsPromise.then(async (items) => ({ items, access: await elabAccess(user.id, items) })),
    profileView(user),
  ]);
  const langPaths = Object.fromEntries(LANGS.map((l) => [l, `/${l}/elaborations`])) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "sectionElaborations"), href: base },
      ]}
    >
      <WithProfileAside lang={lang} profile={profile}>
        <ElaborationsHub lang={lang} catalog={catalog} items={items} access={access} type={type} />
      </WithProfileAside>
    </PageShell>
  );
}

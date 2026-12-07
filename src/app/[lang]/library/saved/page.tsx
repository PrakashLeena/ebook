import type { Metadata } from "next";
import Link from "next/link";

import { WithProfileAside } from "@/components/account/ProfileAside";
import { SaveButton } from "@/components/account/SaveButton";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { PaperCover } from "@/components/resources/PaperCover";
import { type AppUser, requireStudentPage } from "@/lib/auth/session";
import { getCatalog } from "@/lib/db/queries";
import { profileView } from "@/lib/library/profile";
import { listSaved } from "@/lib/library/saved";
import { MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { t } from "@/shared/i18n/ui";
import { elaborationViewerUrl, resourceUrl } from "@/shared/urls";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/library/saved">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "navSaved"), robots: { index: false, follow: false } };
}

/** "/[lang]/library/saved" — the student's saved items they can still open (docs/13 B5). */
export default async function SavedPage({ params }: PageProps<"/[lang]/library/saved">) {
  const lang = langParam((await params).lang);
  const session = await requireStudentPage(lang, `/${lang}/library/saved`);
  const user = session.user as AppUser;
  const [items, catalog, profile] = await Promise.all([listSaved(user.id), getCatalog(), profileView(user)]);
  const subjects = new Map(catalog.subjects.map((s) => [s.id, s]));
  const labels = { save: t(lang, "saveItem"), saved: t(lang, "savedState"), buyToSave: t(lang, "buyToSave"), remove: t(lang, "removeSaved") };

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs("/library/saved")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "myLibrary"), href: `/${lang}/library` },
        { label: t(lang, "navSaved"), href: `/${lang}/library/saved` },
      ]}
    >
      <WithProfileAside lang={lang} profile={profile}>
        <h1 className="mb-4 text-2xl font-extrabold">{t(lang, "navSaved")}</h1>
        {items.length === 0 ? (
          <p className="rounded-xl border border-line bg-card p-5 text-ink-2">{t(lang, "savedEmpty")}</p>
        ) : (
          <ul className="card-grid">
            {items.map((i) => {
              const title = i.customTitle?.[lang] || i.title[lang] || i.title.en;
              const subject = subjects.get(i.subjectId)?.names[lang] ?? "";
              const isVideo = i.format === "html-video" || i.format === "mp4";
              const open = i.elaboration ? elaborationViewerUrl(lang, i.id) : i.isPaid ? `/${lang}/library/${i.id}` : resourceUrl({ slug: i.slug, medium: i.medium, isPaid: false });
              return (
                <li key={i.id} data-saved-card className="card paper-card flex min-w-0 flex-col overflow-hidden rounded-xl">
                  <Link href={open} prefetch={false} className="paper-cover-link block">
                    <PaperCover
                      subject={subject}
                      year={i.year}
                      type={t(lang, i.elaboration ? (isVideo ? "elabVideo" : "elabNotes") : "bookRibbon")}
                      medium={MEDIUM_LABEL[i.medium][lang].toUpperCase()}
                      lang={lang}
                      variant={i.elaboration ? "answer" : "paper"}
                    />
                  </Link>
                  <div className="flex flex-1 flex-col gap-1.5 p-2">
                    <Link href={open} prefetch={false} title={title} className="line-clamp-2 text-xs leading-snug font-semibold wrap-anywhere hover:underline">
                      {title}
                    </Link>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                      <Link href={open} prefetch={false} className="text-sm font-bold text-free">
                        {t(lang, "elabOpen")}
                      </Link>
                      <SaveButton id={i.id} initialSaved canSave labels={labels} variant="remove" />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </WithProfileAside>
    </PageShell>
  );
}

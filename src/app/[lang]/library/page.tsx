import type { Metadata } from "next";
import Link from "next/link";
import { Types } from "mongoose";
import { redirect } from "next/navigation";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Resource } from "@/lib/db/models";
import { WithProfileAside } from "@/components/account/ProfileAside";
import { type AppUser, getSession } from "@/lib/auth/session";
import { profileView } from "@/lib/library/profile";
import { tf, t } from "@/shared/i18n/ui";
import { langParam } from "../params";
import { trusted } from "@/lib/db/trusted";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/library">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "myLibrary"), robots: { index: false, follow: false } };
}

export default async function LibraryPage({ params }: PageProps<"/[lang]/library">) {
  const lang = langParam((await params).lang);
  const session = await getSession();
  if (!session) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/library`)}`);
  await connectDb();
  const entitlements = await Entitlement.find({ userId: session.user.id, revoked: false }, { resourceId: 1, orderId: 1, lastReadPage: 1 }).lean();
  const ids = [...new Set(entitlements.map((entitlement) => String(entitlement.resourceId)))].map((id) => new Types.ObjectId(id));
  const resources = await Resource.find(
    { _id: trusted({ $in: ids }), status: "published", isPaid: true, pagesReady: true },
    { title: 1, customTitle: 1, pageCount: 1, slug: 1 },
  ).lean();
  const byResource = new Map<string, (typeof entitlements)[number]>();
  for (const entitlement of entitlements) if (!byResource.has(String(entitlement.resourceId))) byResource.set(String(entitlement.resourceId), entitlement);

  return (
    <PageShell lang={lang} wide langPaths={samePathAllLangs("/library")} crumbs={[]}>
      <WithProfileAside lang={lang} profile={await profileView(session.user as AppUser)}>
      <main className="mx-auto grid max-w-5xl gap-5 py-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t(lang, "myLibrary")}</h1>
          <Link href={`/${lang}/account`} className="text-sm font-semibold underline">{t(lang, "accountTitle")}</Link>
        </div>
        {resources.length === 0 ? (
          <p className="rounded-xl border border-line bg-card p-5 text-ink-2">{t(lang, "noLibraryItems")}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((resource) => {
              const id = String(resource._id);
              const entitlement = byResource.get(id);
              const pages = resource.pageCount ?? 1;
              const current = Math.min(entitlement?.lastReadPage ?? 1, pages);
              const title = resource.customTitle?.[lang] || resource.title[lang] || resource.title.en;
              return (
                <li key={id} className="grid gap-3 rounded-xl border border-line bg-card p-4">
                  <div className="grid aspect-[4/3] place-items-center rounded-lg bg-ink text-center text-lg font-bold text-white">{title}</div>
                  <h2 className="font-bold">{title}</h2>
                  <div className="h-2 overflow-hidden rounded-full bg-line" aria-label={`${Math.round((current / pages) * 100)}%`}>
                    <div className="h-full bg-free" style={{ width: `${Math.min(100, (current / pages) * 100)}%` }} />
                  </div>
                  <p className="text-sm text-ink-2">{tf(lang, "continueReading", { page: current })}</p>
                  <Link href={`/${lang}/library/${id}`} className="flex min-h-11 items-center justify-center rounded-lg bg-free px-4 font-bold text-white">
                    {t(lang, "continueReading").replace("{page}", String(current))}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      </WithProfileAside>
    </PageShell>
  );
}

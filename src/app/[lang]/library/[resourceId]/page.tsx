import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { LibraryReader } from "@/components/library/LibraryReader";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { getSession } from "@/lib/auth/session";
import { ownedLibraryItem } from "@/lib/library/owned";
import { tf, t } from "@/shared/i18n/ui";
import { objectId } from "@/lib/validation/common";
import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/library/[resourceId]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "myLibrary"), robots: { index: false, follow: false } };
}

export default async function LibraryBookPage({ params }: PageProps<"/[lang]/library/[resourceId]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const id = objectId.safeParse(p.resourceId);
  if (!id.success) notFound();
  const session = await getSession();
  if (!session) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/library/${id.data}`)}`);
  const item = await ownedLibraryItem(session.user.id, id.data);
  if (!item) notFound();
  const title = item.resource.customTitle?.[lang] || item.resource.title[lang] || item.resource.title.en;
  const user = session.user;
  const paidDate = item.order.paidAt?.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" }) ?? "";

  return (
    <PageShell lang={lang} langPaths={samePathAllLangs(`/library/${id.data}`)} crumbs={[]}>
      <main className="mx-auto grid max-w-5xl gap-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-extrabold">{title}</h1>
          <Link href={`/${lang}/library`} className="text-sm underline">{t(lang, "myLibrary")}</Link>
        </div>
        <p className="rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink-2">
          {tf(lang, "licensedPages", { name: user.name })}
        </p>
        <LibraryReader
          resourceId={id.data}
          pageCount={item.resource.pageCount ?? 0}
          initialPage={item.entitlement.lastReadPage ?? 1}
          name={user.name}
          email={user.email}
          orderId={item.order.orderId}
          paidDate={paidDate}
          labels={{
            page: t(lang, "pageLabel"),
            of: t(lang, "pageOf"),
            previous: t(lang, "previousPage"),
            next: t(lang, "nextPage"),
            pageUnavailable: t(lang, "pageUnavailable"),
            pageLimitReached: t(lang, "pageLimitReached"),
            progressSaveFailed: t(lang, "progressSaveFailed"),
            readerPaused: t(lang, "readerPaused"),
            zoomIn: t(lang, "zoomIn"),
            zoomOut: t(lang, "zoomOut"),
            dark: t(lang, "darkMode"),
          }}
        />
      </main>
    </PageShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { t } from "@/shared/i18n/ui";
import { langParam } from "../../params";

export async function generateMetadata({ params }: PageProps<"/[lang]/download/[orderId]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "paidDownloadRetired"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Legacy token-download page; the proxy responds with HTTP 410 before rendering this fallback. */
export default async function RetiredPaidDownloadPage({ params }: PageProps<"/[lang]/download/[orderId]">) {
  const lang = langParam((await params).lang);
  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/download/retired")} crumbs={[]}>
      <main className="mx-auto grid max-w-md gap-3 py-8 text-center">
        <h1 className="text-xl font-bold">{t(lang, "paidDownloadRetired")}</h1>
        <Link href={`/${lang}/login`} className="underline">{t(lang, "login")}</Link>
      </main>
    </PageShell>
  );
}

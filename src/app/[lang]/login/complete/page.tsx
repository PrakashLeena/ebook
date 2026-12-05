import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignupComplete } from "@/components/auth/SignupComplete";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirect";
import { t } from "@/shared/i18n/ui";

import { langParam } from "../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/login/complete">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "settingUpAccount"), robots: { index: false, follow: false } };
}

/** After Sign up auth: save the answers kept in sessionStorage to the profile, then go to `next`. */
export default async function SignupCompletePage({ params, searchParams }: PageProps<"/[lang]/login/complete">) {
  const lang = langParam((await params).lang);
  const query = await searchParams;
  const requested = Array.isArray(query.next) ? query.next[0] : query.next;
  const fallback = `/${lang}/account`;
  const safe = safeNextPath(requested, fallback);
  const next = safe.startsWith(`/${lang}/`) ? safe : fallback;
  if (!(await getSession())) redirect(`/${lang}/login?next=${encodeURIComponent(next)}`);
  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/login/complete")} crumbs={[]}>
      <main className="mx-auto grid max-w-md gap-4 py-10 text-center">
        <p className="text-ink-2" role="status">{t(lang, "settingUpAccount")}</p>
        <SignupComplete next={next} lang={lang} />
      </main>
    </PageShell>
  );
}

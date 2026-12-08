import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountSettings } from "@/components/auth/AccountSettings";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { connectDb } from "@/lib/db/connect";
import { authRef } from "@/lib/auth/ids";
import Link from "next/link";

import { getSession } from "@/lib/auth/session";
import { practiceHistory } from "@/lib/db/queries/practice";
import { practiceUrl } from "@/shared/mcq";
import { t } from "@/shared/i18n/ui";
import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "accountTitle"), robots: { index: false, follow: false } };
}

export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const lang = langParam((await params).lang);
  const session = await getSession();
  if (!session) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/account`)}`);
  if ((session.user as typeof session.user & { role?: string }).role !== "STUDENT") redirect("/admin");
  const conn = await connectDb();
  const sessions = await conn.connection.db!
    .collection("session")
    .find({ userId: authRef(session.user.id), expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(2)
    .project<{ _id: unknown; createdAt?: Date; userAgent?: string }>({ _id: 1, createdAt: 1, userAgent: 1 })
    .toArray();
  const history = await practiceHistory(session.user.id);
  const user = session.user as typeof session.user & { preferredLang?: string; preferredMedium?: string; grade?: number | null; phone?: string };
  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/account")} crumbs={[]}>
      <main className="mx-auto grid max-w-xl gap-4 py-6">
        <h1 className="text-2xl font-extrabold">{t(lang, "accountTitle")}</h1>
        <AccountSettings
          lang={lang}
          initial={{
            name: user.name,
            email: user.email,
            preferredLang: user.preferredMedium ?? user.preferredLang ?? lang,
            grade: user.grade ?? null,
            phone: user.phone ?? "",
            sessions: sessions.map((item) => ({
              id: String(item._id),
              createdAt: item.createdAt?.toISOString() ?? null,
              userAgent: item.userAgent ?? t(lang, "unknownDevice"),
              current: String(item._id) === String(session.session.id),
            })),
          }}
          labels={{
            save: t(lang, "saveProfile"),
            saved: t(lang, "profileSaved"),
            phone: t(lang, "phoneLabel"),
            medium: t(lang, "preferredMedium"),
            grade: t(lang, "gradeLevel"),
            devices: t(lang, "activeDevices"),
            signOut: t(lang, "signOutDevice"),
            delete: t(lang, "deleteAccount"),
            deleteConfirm: t(lang, "deleteAccountConfirm"),
            library: t(lang, "myLibrary"),
            name: t(lang, "profileName"),
            email: t(lang, "profileEmail"),
            saveFailed: t(lang, "profileSaveFailed"),
            deleteFailed: t(lang, "accountDeleteFailed"),
            current: t(lang, "currentDevice"),
            unknown: t(lang, "unknownDevice"),
          }}
        />
        {/* docs/18 S5: the student's latest MCQ Practice attempts. */}
        <section className="card rounded-2xl p-4">
          <h2 className="mb-2 text-base font-extrabold">{t(lang, "practiceHistory")}</h2>
          {history.length === 0 ? (
            <p className="text-sm text-ink-2">{t(lang, "practiceHistoryEmpty")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    {h.slug && h.medium ? (
                      <Link href={practiceUrl(h.medium, h.slug)} prefetch={false} className="line-clamp-2 font-semibold hover:underline">
                        {h.title?.[lang] ?? h.slug}
                      </Link>
                    ) : (
                      <span className="line-clamp-2 font-semibold text-ink-2">{h.title?.[lang] ?? "—"}</span>
                    )}
                    <span className="block text-xs text-ink-2">
                      {new Intl.DateTimeFormat(`${lang}-LK`, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(new Date(h.submittedAt))}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-ink/8 px-2.5 py-1 font-extrabold tabular-nums">
                    {h.score}/{h.total}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </PageShell>
  );
}

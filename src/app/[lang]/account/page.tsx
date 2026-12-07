import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountSettings } from "@/components/auth/AccountSettings";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { connectDb } from "@/lib/db/connect";
import { authRef } from "@/lib/auth/ids";
import { getSession } from "@/lib/auth/session";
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
      </main>
    </PageShell>
  );
}

import Link from "next/link";
import { lang as rootLang } from "next/root-params";

import { isLang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

/** 403 for public pages — today only an invalid / revoked download link. */
export default async function LangForbidden() {
  const value = await rootLang();
  const lang = isLang(value) ? value : "en";
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl font-extrabold text-ink-2">403</p>
      <h1 className="text-xl font-bold">{t(lang, "downloadLinkInvalid")}</h1>
      <Link href={`/${lang}/resend-link`} className="rounded-[10px] bg-ink px-5 py-3 font-bold text-white">
        {t(lang, "lostLink")}
      </Link>
      <Link href={`/${lang}`} className="text-sm underline">
        {t(lang, "home")}
      </Link>
    </main>
  );
}

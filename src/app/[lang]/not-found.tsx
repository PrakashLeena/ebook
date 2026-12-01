import Link from "next/link";
import { lang as rootLang } from "next/root-params";

import { isLang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

export default async function LangNotFound() {
  const value = await rootLang();
  const lang = isLang(value) ? value : "en";
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl font-extrabold text-ink-2">404</p>
      <h1 className="text-xl font-bold">{t(lang, "notFoundTitle")}</h1>
      <Link href={`/${lang}`} className="rounded-[10px] bg-ink px-5 py-3 font-bold text-white">
        {t(lang, "home")}
      </Link>
    </main>
  );
}

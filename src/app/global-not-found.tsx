import type { Metadata } from "next";
import Link from "next/link";

import { LANGS } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

import { notoSans, notoSansSinhala, notoSansTamil } from "./fonts";
import "./globals.css";

export const metadata: Metadata = { title: "404", robots: { index: false } };

/** 404 for URLs that match no route at all (the app has several root layouts). */
export default function GlobalNotFound() {
  return (
    <html lang="en-LK" className={`${notoSans.variable} ${notoSansSinhala.variable} ${notoSansTamil.variable}`}>
      <body>
        <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-5xl font-extrabold text-ink-2">404</p>
          {LANGS.map((lang) => (
            <p key={lang} lang={lang} className="text-lg font-bold">
              {t(lang, "notFoundTitle")}
            </p>
          ))}
          <Link href="/" className="mt-2 rounded-[10px] bg-ink px-5 py-3 font-bold text-white">
            e-book
          </Link>
        </main>
      </body>
    </html>
  );
}

"use client";

import { useEffect } from "react";

import type { Lang } from "@/shared/i18n/locales";

/**
 * Remembers the medium of the page the visitor actually opened, for "/" (docs/20 U6). Done in the
 * browser, not in the proxy: a router *prefetch* of /en/… (the root page's links) is not a visit, and
 * a Set-Cookie from the proxy cannot tell the two apart (Next hides its prefetch headers from the
 * proxy) — so a first-time visitor was silently given "en". It also keeps static pages cookie-free.
 */
export function RememberLang({ lang }: { lang: Lang }) {
  useEffect(() => {
    document.cookie = `ebook_lang=${lang}; path=/; max-age=31536000; samesite=lax`;
  }, [lang]);
  return null;
}

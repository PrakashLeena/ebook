import type { Metadata } from "next";

import { baseMetadata, baseViewport } from "@/config/metadata";

import { notoSans } from "../fonts";
import "../globals.css";

export const metadata: Metadata = { ...baseMetadata, robots: { index: false, follow: false }, other: { google: "notranslate" } };
export const viewport = baseViewport;

// Root layout for /admin (English-only, noindex). The role check lives in (panel)/layout.tsx.
// docs/15 P2: translate="no" + the google notranslate meta — Chrome on phones with a Tamil/Sinhala
// locale auto-translates this English UI, wraps text nodes in <font>, and React's next update then
// throws NotFoundError (removeChild/insertBefore) → "Application error: a client-side exception".
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`${notoSans.variable} antialiased notranslate`}>
      <body>{children}</body>
    </html>
  );
}

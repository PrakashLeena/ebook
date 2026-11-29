import type { Metadata } from "next";

import { baseMetadata, baseViewport } from "@/config/metadata";

import { notoSans } from "../fonts";
import "../globals.css";

export const metadata: Metadata = { ...baseMetadata, robots: { index: false, follow: false } };
export const viewport = baseViewport;

// Root layout for /admin (English-only, noindex). The role check lives in (panel)/layout.tsx.
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${notoSans.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}

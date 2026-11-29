import { baseMetadata, baseViewport } from "@/config/metadata";

import { notoSans, notoSansSinhala, notoSansTamil } from "../fonts";
import "../globals.css";

export const metadata = baseMetadata;
export const viewport = baseViewport;

/** Root layout for "/" only — the medium selector shows all three scripts, so load all fonts. */
export default function HomeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-LK" className={`${notoSans.variable} ${notoSansSinhala.variable} ${notoSansTamil.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}

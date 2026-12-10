import { ImageResponse } from "next/og";

import { loadResourcePage } from "@/components/resources/resourcePageData";
import { siteConfig } from "@/config/site";
import { MEDIUM_LABEL, PART } from "@/shared/i18n/dictionary";
import { displayTitle } from "@/lib/seo/resource";

import { langParam, resourceSlugParam } from "../../params";

export const alt = "Past paper cover";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 86400;

export default async function OpenGraphImage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const p = await params;
  const data = await loadResourcePage(langParam(p.lang), resourceSlugParam(p.slug), "paper");
  const { r, names, lang } = data;
  const type = r.part === "full" ? names.category.singular[lang] : PART[r.part][lang];
  const title = displayTitle(r, lang);
  const variant = r.part === "marking-scheme" || r.part === "answers" ? "#70440d" : "#2f6b5e";

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        gap: 86,
        padding: "58px 110px",
        backgroundColor: "#faf7f0",
        color: "#1b2a4a",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          width: 335,
          height: 448,
          flexShrink: 0,
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "28px 22px 22px 58px",
          border: "1px solid #d5d0c4",
          borderRadius: 16,
          backgroundColor: "#fff",
          backgroundImage: "repeating-linear-gradient(to bottom, #fff 0 27px, #dce5ef 28px, #fff 29px)",
          boxShadow: "0 8px 24px rgba(27,42,74,.18)",
        }}
      >
        <div style={{ position: "absolute", left: 40, top: 0, bottom: 0, width: 1, backgroundColor: "#c8372d" }} />
        <div style={{ display: "flex", fontSize: 24, fontWeight: 800, lineHeight: 1.2, overflowWrap: "anywhere" }}>
          {names.subject.names[lang]}
        </div>
        <div style={{ display: "flex", color: "#c8372d", fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
          {r.year ?? ""}
        </div>
        <div style={{ display: "flex", color: variant, fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>
          {type}
        </div>
        <div style={{ display: "flex", color: "#4a5875", fontSize: 14, fontWeight: 600, letterSpacing: 1 }}>
          {MEDIUM_LABEL[r.medium][lang].toUpperCase()}
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 800, lineHeight: 1.15, overflowWrap: "anywhere" }}>
          {title}
        </div>
        <div style={{ display: "flex", color: "#4a5875", fontSize: 22 }}>{siteConfig.name} · {siteConfig.url.replace(/^https?:\/\//, "")}</div>
      </div>
    </div>,
    {
      ...size,
      // docs/18 S7.2: crawlers fetch this on every share; cache it at the CDN for a day.
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}

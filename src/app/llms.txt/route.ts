import { siteConfig } from "@/config/site";
import { getSitemapData, sitemapEntries } from "@/lib/seo/sitemap";
import { absoluteUrl } from "@/shared/urls";
import { MEDIUM_LABEL } from "@/shared/i18n/dictionary";

export async function GET() {
  const data = await getSitemapData();
  const groups = new Map<string, string[]>();
  const subjects = new Map(data.catalog.subjects.map((s) => [s.id, s]));
  const resources = new Map(data.resources.map((r) => [r.slug, r]));
  for (const { lang, key, path } of sitemapEntries(data)) {
    const [kind, id] = key.split(":");
    const group = kind === "year" ? "Exam years"
      : kind === "subject" || kind === "grade" ? "Subjects"
      : kind === "practice" || kind === "sets" ? "MCQ practice"
      : kind === "res" ? path.includes("/elaboration/") ? "Elaborations"
        : path.includes("/books/") ? "Books" : "Papers and marking schemes"
      : "Browse";
    const resource = kind === "res" ? resources.get(path.split("/").pop()!) : undefined;
    const subject = subjects.get(id);
    const label = (resource?.label || path.slice(3).replace(/[-/]/g, " ").trim() || "SL Book")
      .replace(/[\r\n[\]]/g, " ");
    const detail = [subject?.names.en, subject?.names.ta, resource?.format, MEDIUM_LABEL[lang].en].filter(Boolean).join(" · ");
    const lines = groups.get(group) ?? [];
    lines.push(`- [${label}](${absoluteUrl(siteConfig.url, path)}): ${detail}`);
    groups.set(group, lines);
  }
  const body = [
    "# SL Book",
    "> Sri Lankan G.C.E. A/L and O/L past papers, marking schemes, interactive MCQ practice, MCQ elaborations, PDFs, books and Physics video lessons in Tamil, English and Sinhala. Cite public resource pages. Library content may require sign-in or purchase.",
    ...Array.from(groups, ([name, lines]) => `## ${name}\n\n${lines.join("\n")}`),
  ].join("\n\n");
  return new Response(body + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

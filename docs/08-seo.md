# 08 — SEO

Keyword source: `sri_lanka_e_book_master_seo_keywords_trilingual_tanglish_singlish.txt` (project root).

## 1. `src/config/seo.ts` — structure
```ts
// ─────────────────────────────────────────────────────────────
// SEO KEYWORDS — edit freely. [INSERT_SEO_KEYWORDS_HERE]
// Converted from the master keyword file. Keep each list ≤ ~15 per page in <meta keywords>
// (Google ignores the tag, Bing uses it lightly — the real value is in titles/descriptions/H1/body).
// ─────────────────────────────────────────────────────────────
export const GLOBAL_KEYWORDS: Record<Lang | "tanglish" | "singlish", string[]> = { /* section 1 */ };
export const LEVEL_KEYWORDS:  Record<"al"|"ol"|"grade", Record<...>> = { /* sections 2, 9.1, 10.1 */ };
export const STREAM_KEYWORDS: Record<Stream, ...> = { /* section 2 stream lines */ };
export const SUBJECT_KEYWORDS: Record<`${Level}:${subjectSlug}`, { en: string[]; ta: string[]; si: string[]; tanglish: string[]; singlish: string[] }> = { /* sections 3–7, 9.2, 10.2 */ };
export const SPECIAL_KEYWORDS = { fwc: [...], mora: [...], schools: [...], provinces: [...], vivarana: [...] }; // section 8
export const COMMERCIAL_KEYWORDS = [ /* section 11 */ ];

// Programmatic matrix (section 12) — generate, don't hand-write
export function subjectKeywords(o: { level; subject: L3; lang; categories: L3[]; years: number[] }): string[]
export function gradeKeywords(o: { grade; subject: L3; lang; term?; sources: L3[] }): string[]
```
Tanglish/Singlish terms go into **meta keywords + a short "Also searched as" line in the page footer area of subject pages** (small text, natural, max one line) — this is what actually helps ranking for romanised searches. Never keyword-stuff hidden text.

## 2. `generateMetadata()` per route
| Route | `<title>` pattern (≤ 60 chars where possible) | description |
|---|---|---|
| `/` | e-book — Sri Lanka Past Papers (Tamil, English, Sinhala) | trilingual one-liner |
| `/[lang]` | `{LEVELS} Past Papers PDF – {Medium} Medium | e-book` | |
| `/[lang]/al/[stream]` | `A/L {Stream} Stream Past Papers – {Medium} Medium` | lists subjects |
| `/[lang]/al/[stream]/[subject]/[cat]` | `A/L {Subject} {Category} PDF ({minYear}–{maxYear}) – {Medium} Medium` | "Free download … marking schemes …" with real counts |
| `/[lang]/ol/[subject]` | `O/L {Subject} Past Papers & Marking Schemes – {Medium} Medium` | |
| `/[lang]/grade/[g]/[subject]` | `Grade {g} {Subject} Term Test Papers – {Medium} Medium` | mentions provinces present |
| `/[lang]/books/[slug]` | `{Book title} – PDF e-book | e-book` | description + price |

Titles/descriptions are written **in the page language** using dictionary terms (Sinhala page → Sinhala title), with the English exam name kept where people search it (e.g. `A/L භෞතික විද්‍යාව පසුගිය ප්‍රශ්න පත්‍ර PDF`).

Each page also sets:
- `alternates.canonical` → own URL; **for shared subjects → `/{lang}/al/{primaryStream}/{subject}/...`**; filtered grade URLs (`?term=`) → base.
- `alternates.languages` → `{ "ta-LK": "/ta/...", "en-LK": "/en/...", "si-LK": "/si/...", "x-default": "/" }` — only include a language if that subject exists in that medium.
- `openGraph` (title, description, url, siteName "e-book", locale `ta_LK`/`en_LK`/`si_LK`, image `/og/{level}.png` or dynamic `opengraph-image.tsx` with the subject name) + `twitter: summary_large_image`.
- `robots`: index for public catalog; `noindex` for account, checkout, payment, login, admin, empty subject pages (0 resources).
- `<html lang>`: `ta-LK` / `en-LK` / `si-LK` from `[lang]` layout.

## 3. `app/sitemap.ts`
Generated from DB (subjects × mediums × categories-with-content, grades, books). Use `generateSitemaps()` to split per language if > 50k URLs. `lastModified` = latest resource `updatedAt` in that page. Include `alternates.languages` per entry. Exclude canonical duplicates (shared subject non-primary streams).

## 4. `app/robots.ts`
```ts
{ rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/*/account", "/*/checkout", "/*/payment"] }],
  sitemap: `${SITE}/sitemap.xml`, host: SITE }
```

## 5. JSON-LD (`<script type="application/ld+json">` in Server Components)
- Root layout: `EducationalOrganization` { name "e-book", url, email `info@annek.tech`, areaServed "LK", availableLanguage ["ta","en","si"] } + `WebSite` with `SearchAction` (when search exists).
- Every sub-page: `BreadcrumbList` (matches visible breadcrumbs).
- Subject/category pages: `CollectionPage` + `ItemList` of `LearningResource` / `DigitalDocument` (name, inLanguage, educationalLevel, datePublished, isAccessibleForFree, encodingFormat "application/pdf").
- Books: `Book` { name, inLanguage, bookFormat "EBook", numberOfPages, offers { price, priceCurrency "LKR", availability InStock, url } }.

## 6. Content signals that matter more than keywords
- Real H1 per page in the page language; a 2–3 sentence intro paragraph per subject page (generated from dictionary + counts: "34 past papers from 2010 to 2024 with marking schemes…").
- Fast LCP (< 1.5 s on 4G) — primary pages are static.
- Internal links: breadcrumbs, related subjects in same stream, "same subject in other medium" links.
- Search Console + Bing Webmaster: submit sitemap; verify each `hreflang` cluster.

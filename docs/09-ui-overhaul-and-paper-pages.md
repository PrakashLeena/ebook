# 09 — UI Overhaul + Individual Paper Pages & Automatic SEO

Supersedes the conflicting parts of `03-ui-design.md` (§1 visuals, §3 card sizing) and **extends** `08-seo.md`.
All existing flows, APIs, security and backend logic stay as they are.

> **Phase 10A override:** `docs/10-ui-library-accounts-mobile.md` §0 and Phase 10A supersede this document's
> visual/branding rules where they conflict: global library-photo background and readability overlays, medium-card
> polish, A/L and O/L past-paper shortcuts/hubs, responsive subject/paper grids, CSS `PaperCover` cards and paper
> hero/OG images, and the branded ANNEK footer. The stream-selection layout and zero-scroll requirements remain.
> For paper previews, stop generating thumbnails for free past papers; books keep their real cover/thumbnail assets.
> Phase 10C, not this UI phase, defines the later student-account and protected-reader behavior.

---

## Part A — Modern, interactive UI (Phase 8A)

### A1. Design direction: "Exam Paper Classic → Exam Paper Modern"
Keep the identity (paper background, navy ink, red margin accent, Noto fonts). Add depth and motion.

| Element | Spec |
|---|---|
| Cards | white, `rounded-2xl`, 1px `--color-line` border, `shadow-[0_1px_2px_rgba(27,42,74,.06),0_4px_16px_rgba(27,42,74,.06)]`. Hover (pointer devices only, `@media (hover:hover)`): `translateY(-3px)` + stronger shadow + border tint. Press: `scale(.98)`. 180 ms ease-out |
| Image cards | image top (or full-bleed with bottom gradient `from-ink/80 to-transparent`), localized title **as HTML text** over/below the image (never rely on text baked into the image) |
| Buttons | primary navy with subtle inner highlight; download button shows icon + size; loading → spinner; success → ✓ for 1.5 s |
| Tabs | active pill with sliding indicator (CSS transform, no JS libs) |
| Lists | rows lift slightly on hover; free/paid badges; year headers sticky with blur backdrop |
| Entrance | content fades/slides up 8px on first paint using CSS `@starting-style` (fallback: none). Stagger cards with `transition-delay: calc(var(--i) * 40ms)` |
| Page transitions | enable the View Transitions API only if the installed Next.js supports it as stable/experimental flag; otherwise skip |
| Skeletons | shimmer placeholders for lists and the package builder |
| Hero strip | `/` and `/[lang]` get a slim hero: site name + one-line tagline in the UI language + subtle CSS/SVG pattern (no photo, zero image bytes) |
| Motion safety | everything disabled under `prefers-reduced-motion: reduce` |

**No Framer Motion.** Everything above is doable in CSS; framer adds ~35 KB+ JS to every page. Only if a specific interaction truly needs it, use `motion`'s `LazyMotion` + `m` in that one client island.

### A2. Card sizing (fixes "giant full-screen boxes") — still zero-scroll
The old spec stretched cards to fill `100dvh`. New rule: **cards have natural, proportional sizes, and the group is centred in the viewport**.

```
Mobile (<640px):   single column, max-width 440px, gap 12px, centred vertically & horizontally
                   card = image (aspect 16/9, max-height 22dvh) + text block (title + 1-line hint)
Tablet/Desktop:    3 cards in a row, max-width 1040px, each card aspect ≈ 4/5, image on top (aspect 16/10)
Streams (5):       mobile → compact rows (icon tile 48px + name + subjects preview), max-width 520px
                   desktop → 3+2 grid of medium cards
Grades (5):        mobile → 2-col grid of square-ish tiles (max 160px), "10" centred on last row
                   desktop → one row of 5 tiles
```
- Zero-scroll is still required on 360×640 for `/`, `/[lang]`, `/[lang]/al`, `/[lang]/grade`. Images **shrink first** (`max-height: Ndvh`), and under `max-height: 600px` the level-card images are hidden (text-only cards) so nothing scrolls.
- Cards never exceed their max-width; empty space around them is intentional.

### A3. Images
Source folder in the repo: `frondend images/` (typo, contains a space). Move and process them:

| Source | Use | Output (commit these) |
|---|---|---|
| `AL.jpg` (700×393) | A/L level card | `public/images/levels/al.webp` + `.avif`, 800w & 400w |
| `OL.jpg` (547×365) | O/L level card | `public/images/levels/ol.webp` + `.avif`, 800w & 400w (upscaling not allowed — use 547w max) |
| `Gemini_Generated_Image_….jpg` (2400×1792, 2.4 MB) | Grades 6–10 card | `public/images/levels/grade.webp` + `.avif`, 800w & 400w (≤ 60 KB each) |

- Write `scripts/optimize-images.ts` (sharp) so new images can be processed the same way; then delete `frondend images/` from the repo (keep originals outside git if wanted).
- All three are cropped to the **same aspect ratio (16:9)** with `object-cover`, `object-position: left center` (keeps the emblem/text side visible).
- The images contain English text baked in ("G.C.E. A/L", "GRADE 6 - 10 EXAMINATIONS"). On Tamil/Sinhala pages the **localized HTML title is the real heading**; the image is decorative → `alt=""` + `aria-hidden`. Ask the owner for text-free versions later; the code must not depend on the baked text.
- ⚠️ The images show the **Sri Lanka national emblem**. A private site using it can look like an official Department of Examinations site, and use of the emblem may be restricted. Add a footer line in all 3 languages: *"e-book is an independent platform and is not affiliated with the Department of Examinations, Sri Lanka."* — and flag to the owner that emblem-free images are the safer choice before launch.
- Medium cards (Tamil/English/Sinhala) get **no photos**: large native-script glyph (அ / A / අ) in a tinted circle + name + "Tamil Medium" — typographic, zero image bytes.
- Streams, subjects, grades use `lucide-react` icons in tinted tiles (no extra photos).

### A4. Performance rules (must hold after the redesign)
- `next/image` for the 3 level images with `sizes="(max-width:640px) 92vw, 340px"`; `priority` (or `fetchPriority="high"`) **only on the first card**; others lazy.
- Paper thumbnails (Part B) are pre-generated WebP in R2 and rendered with `unoptimized` (or a custom loader) — **do not** route thousands of thumbnails through Vercel Image Optimization (Hobby plan quota).
- Budgets on primary screens (Lighthouse mobile, simulated 4G): Performance ≥ 90, LCP ≤ 2.0 s, CLS ≤ 0.05, images above the fold ≤ 150 KB total, JS ≤ 150 KB gz (unchanged).
- Fonts: keep `display: swap`, only the current script + Latin.

### A5. Acceptance checks (8A)
- Screenshots at 360×640, 390×844, 768×1024, 1440×900 for `/`, `/ta`, `/si/al`, `/en/grade`, a subject page — attach to the summary.
- Zero-scroll test (scrollHeight ≤ innerHeight) still passes on the 4 primary screens in all 3 languages.
- Lighthouse scores for `/` and `/ta` reported.
- Reduced-motion: no transforms/animations.

---

## Part B — Every paper/book gets its own page (Phase 8B)

### B1. URL scheme
```
/[lang]/paper/[slug]     → every resource that is not a paid book (past papers, model, FWC, notes…)
/[lang]/books/[slug]     → paid books (existing route; becomes the same "resource page" component)
```
Helper `resourceUrl(resource)` in `src/lib/urls.ts` — the **only** place URLs for resources are built.

**Why a flat URL and not `/al/[stream]/[subject]/[slug]`:** shared subjects (ICT is in 4 streams) would create 4 URLs for one paper (duplicate content), and changing a subject's streams in admin would break URLs. Flat URLs never change; the hierarchy still appears in breadcrumbs (via `primaryStream`).

### B2. Slugs (readable + unique + stable)
- Format (regenerate for all existing resources now, pre-launch):
  `{year}-{level}-{subject}-{category-singular}-{term?}-{source?}-{part?}-{medium-word}-medium`
  e.g. `2023-al-physics-past-paper-marking-scheme-tamil-medium`, `2024-grade-7-maths-term-2-western-province-sinhala-medium`.
  `medium-word` = `tamil | english | sinhala`. Collisions → `-2`, `-3` (unique index already exists).
- **Stability:** once a resource is published its slug is frozen. If an admin edit changes the generated slug, the old one is pushed to `previousSlugs: string[]` (unique sparse multikey index) and the page **308-redirects** old → new. Never 404 a URL that was ever public.
- Archived resources → **410 Gone** (tells Google to drop it); drafts → 404.

### B3. Page layout — the paper is the first thing on screen
On 360×640 everything in **bold** must be visible without scrolling:
```
Breadcrumbs: Home › A/L › Bio/Maths › Physics › Past Papers          (1 line, truncates middle)
**H1: 2023 A/L Physics Past Paper – Marking Scheme**                 (localized title)
**Chips: 2023 · A/L · Physics · Marking Scheme · Tamil Medium · DoE**
**[⬇ Download PDF — Free · 1.2 MB · 6 pages]**     or     **[Buy — Rs. 350]**  (+ "Watermarked PDF, 5 downloads")
[📦 Download all parts of 2023 (ZIP)]     ← only if siblings exist; uses existing /api/package
────────────────────────────────────────
Preview: Phase 10A text-based `PaperCover` (paid books retain their cover/thumbnail)
Other parts of this paper: Part I · Part II · Marking Scheme          (siblings)
Same paper in other mediums: தமிழ் · සිංහල                            (= hreflang alternates)
More Physics past papers: 2024 · 2022 · 2021 · 2020 …                (±4 years, same subject/category/medium)
About this paper: 2–3 generated sentences with real facts (exam, year, medium, parts, pages, syllabus, source)
← Back to Physics past papers
```
- Subject/grade lists: the row **title links to the paper page**; the download icon stays a direct one-tap download.
- `/api/download/...` links get `rel="nofollow"`.

### B4. Thumbnails (preview + og:image)
- New fields on Resource: `thumbKey?: string`, `thumbWidth?`, `thumbHeight?`.
- **At admin upload:** the admin browser renders page 1 with `pdfjs-dist` (dynamically imported only in admin) → 600px-wide WebP (~30–60 KB) → presigned PUT to the public bucket `thumbs/{resourceId}-{sha8}.webp`. No server CPU.
- **Backfill** existing resources: `npm run thumbs:backfill` (Node, `pdfjs-dist` + `@napi-rs/canvas`), idempotent.
- Phase 10A override: do not generate or display page-one thumbnails for free past papers; render their `PaperCover`
  from subject, year, paper type and medium instead. Books retain their real cover/thumbnail images. Existing thumbnail
  generation and backfill therefore apply only to resources that still use image previews.

### B5. `generateMetadata()` for resource pages
| Field | Rule |
|---|---|
| title | Localized, intent-first, ≤ ~65 chars: en `2023 A/L Physics Marking Scheme PDF – Tamil Medium`; si/ta use dictionary terms + "PDF". Site name appended by the layout template only if it still fits |
| description | ≤ 155 chars, unique: `Free download: {title}. {pages} pages · {size}. Also available: Part I, Part II.` (paid: price + "watermarked PDF") |
| canonical | own URL (after redirects) |
| hreflang | **only** the equivalent resources that actually exist in other mediums (same level, subject, category, year, term, source, part) + `x-default` → English version if it exists, else self. Never point hreflang at a page that doesn't exist |
| openGraph / twitter | title, description, url, locale (`ta_LK`/`en_LK`/`si_LK`), image = Phase 10A dynamic `PaperCover` for papers; book cover for books, `summary_large_image` |
| robots | index,follow for published; noindex for anything else |

### B6. JSON-LD on resource pages
- Free paper/notes: `LearningResource` { name, url, inLanguage (`ta`/`en`/`si`), learningResourceType ("Past exam paper" / "Marking scheme" / "Model paper" / "Short notes"), educationalLevel ("G.C.E. Advanced Level" …), about (subject), datePublished, isAccessibleForFree: true, encodingFormat "application/pdf", numberOfPages, provider (EducationalOrganization e-book), image (thumb) }.
- Paid book: `Book` { name, inLanguage, bookFormat EBook, numberOfPages, image, offers { price, priceCurrency LKR, availability InStock, url } }.
- Always + `BreadcrumbList` matching visible breadcrumbs. Serialize safely (`<` → `<`).

### B7. Rendering & freshness (automatic for future uploads)
- Resource pages: `generateStaticParams` → `[]` (render on first request), `revalidate = 86400`, cache tags `resource:<id>`, `resources:<subjectId>`, `sitemap`.
- **Admin publish / edit / paid toggle / archive** (existing actions) additionally call `revalidateTag("resource:<id>")`, `revalidateTag("sitemap")` and revalidate the sibling pages (their "other parts" block changes). → a new upload has its page, metadata and sitemap entry **immediately**, zero manual SEO work.
- Dictionary edits regenerate titles (existing) → also revalidate affected resource tags. Slugs do **not** change on dictionary edits.

### B8. Sitemap
- `app/sitemap.ts` with `generateSitemaps()`: one sitemap per language for catalog pages + resource pages, split into chunks of 10 000 URLs (`/sitemap/ta-0.xml` …). Sitemap index at `/sitemap.xml`.
- Each entry: `url`, `lastModified` = `updatedAt`, `alternates.languages` = existing equivalents only. Exclude drafts, archived, and non-canonical duplicates.
- Revalidate with tag `sitemap` (+ `revalidate = 3600` safety net).
- **IndexNow** (Bing, Yandex, Seznam): on publish/unpublish POST the URL to `https://api.indexnow.org/indexnow` with a key file at `/public/{INDEXNOW_KEY}.txt` (env `INDEXNOW_KEY`, optional; skip silently if unset). Google has no ping API for normal pages — submit the sitemap once in Search Console; Google re-reads it.

### B9. Honest SEO notes (for the owner)
- Nobody can guarantee rank #1. What actually helps here: unique title per paper, fast pages, real facts on each page, strong internal linking (siblings/years/mediums), clean hreflang, and the sitemap.
- Thousands of near-identical pages can be judged "thin". The generated "About this paper" facts, the sibling/year links and a real preview image are what make each page distinct — don't skip them.

### B10. Acceptance checks (8B)
- Every published resource returns 200 at `resourceUrl()`; no duplicate slugs; an old slug 308s to the new one; archived → 410; draft → 404.
- Above-the-fold check at 360×640: H1, chips and Download/Buy visible without scrolling (all 3 languages).
- Print the `<head>` (title, description, canonical, hreflang, og) and JSON-LD for: one free A/L paper (ta), one grade paper (si), one paid book (en).
- Upload a new paper in admin → within one request its page exists, it appears in the sitemap chunk, and (if `INDEXNOW_KEY` set) IndexNow returned 200/202.
- Google Rich Results Test–valid JSON-LD (validate structure with a unit test).
- Lighthouse mobile on a resource page: Performance ≥ 90, SEO 100.

---

## Paste-ready prompts

### Phase 8A — UI overhaul
```
Read CLAUDE.md, docs/03-ui-design.md and docs/09-ui-overhaul-and-paper-pages.md Part A fully.
Implement Part A exactly: design upgrade (A1), proportional centred cards that still pass zero-scroll (A2), image processing + usage from "frondend images/" (A3, including the not-affiliated footer line in ta/en/si), performance rules (A4). CSS-only motion, no framer-motion.
Keep every existing route, flow and API unchanged. Update docs/03-ui-design.md where Part A supersedes it.
Run the A5 checks and attach the screenshots and Lighthouse numbers in your summary.
Lint, typecheck, test, build must pass. Commit with explicit file paths only (no .env*), then push to main.
```

### Phase 8B — Individual paper pages + full SEO
```
Read CLAUDE.md, docs/08-seo.md and docs/09-ui-overhaul-and-paper-pages.md Part B fully.
Implement Part B (B1–B8) AND everything in docs/08-seo.md that is not yet built (src/config/seo.ts from the keyword file with the [INSERT_SEO_KEYWORDS_HERE] marker, generateMetadata on every catalog route, robots.ts, JSON-LD on catalog pages).
Includes: slug migration script for existing resources (with previousSlugs), resourceUrl() helper used everywhere, paper-first resource page, admin-side page-1 thumbnail generation + backfill script, revalidation hooks on every admin action, sitemap index split per language, optional IndexNow.
Run every B10 check and report results.
Lint, typecheck, test, build must pass. Commit with explicit file paths only (no .env*), then push to main.
```

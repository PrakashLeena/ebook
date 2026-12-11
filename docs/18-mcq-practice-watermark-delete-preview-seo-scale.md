# 18 — MCQ Practice, PDF branding, Delete, Preview, Compact UI, SEO for recent years, Traffic spikes

Owner request 08 Dec 2026. State: docs/15–17 live (`3f3b4ca`), no runtime errors in 24 h. Order: **S1 Delete → S2 Branding → S3 Preview → S4 Compact UI → S5 MCQ Practice → S6 SEO → S7 Scale**. Per section: short plan → build → gate + layout matrix → commit (explicit paths, no `.env*`) → push. Ask before any production data change.

## Corrections to the request (decided)
| Request | Decision | Why |
|---|---|---|
| Stamp the site URL **on every download** | Stamp **once at upload** (and a one-off backfill), store the branded PDF in the public bucket, keep serving it straight from the CDN | Per-download stamping would push every download through a serverless function — exactly what #7 says to avoid, and it would collapse in exam season |
| Preview = show the PDF in the page | Use **pdf.js** (lazy-loaded on the preview page only) | Android Chrome and many phone browsers can't display a PDF inside an `<iframe>`/`<object>`; they force a download |
| "Hover" preview button | Hover on desktop **plus** an always-visible small 👁 icon on touch devices | Phones have no hover |
| MCQ answer key in the page | **Grade on the server** at submit; the page never receives correct answers before submitting | Otherwise anyone can read the key in DevTools; also keeps the key out of scrapers |
| Rank #1 for 2026 | Build year hub pages, freshness signals, IndexNow, internal links; **no guarantees** | 2026 papers can't rank before they exist; we make sure they're indexed within hours of upload |
| Handle traffic spikes on the current setup | See S7.4 — **Vercel Hobby is for non-commercial use** and has hard caps; Atlas M0 has connection/throughput caps | A paid store must be on Vercel Pro; plan the database tier before exam season |

---

## S1 — Admin: hard delete past papers (DB + storage)
- Each row/card in Admin → Past Papers gets **Delete** (⋯ menu on mobile). Confirmation modal shows title, year, medium, file size and what will be removed; the admin must type **DELETE** to enable the button.
- Server (`DELETE /api/admin/resources/[id]?hard=1`, `requireAdmin`, Origin check, audit):
  1. Refuse if anything depends on it: elaborations with `relatedPaperIds` containing it (list them; admin must unlink first) or any entitlement/order (paid items).
  2. Delete R2 objects: the file, thumbnail/cover, rendered pages (`pages/{id}/…`), branded copies, and any cached ZIP bundles that contain it (`bundles/` lookup by resource id → delete those bundle objects + lock docs).
  3. Delete the Mongo document; remove it from SavedItem/ReadingProgress.
  4. Keep a tombstone `{slug, previousSlugs, deletedAt}` so the old URLs return **410 Gone** (not 404) and drop from Google.
  5. Revalidate subject/paper/sitemap/search-index tags; IndexNow ping (URL removed).
- If any storage delete fails, keep the DB record with `status: "archived"` + `deleteError` and show it in admin (retry button) — never leave orphan files silently.
- Bulk delete for selected rows, same modal (lists all items).
- Tests: dependency refusal, objects deleted (mock R2), 410 on old slug, audit row.

## S2 — Website link on every past-paper PDF
- At finalize (admin upload/bulk upload/import) for **free** PDFs: `pdf-lib` adds to **every page** a small footer line, light grey 7–8pt, bottom-centre: `Downloaded from www.slbook.website — free past papers & elaborations` + a clickable link annotation to `https://www.slbook.website/<lang>/paper/<slug>`; also set PDF metadata (Title from the dictionary, Author "SL Book", Subject, Keywords, Creator "www.slbook.website").
- Placement must not cover content: draw inside the bottom margin; if the page has <18pt margin (scanned full-bleed), place it vertically in the right edge margin instead (rotate 90°), smaller, 45% opacity.
- Store the branded file as the served object (new sha8 key → CDN cache-safe); keep the untouched original in the **private** bucket under `originals/` for re-processing.
- `npm run brand:backfill -- --dry-run` for existing papers (report counts/sizes), then `--apply` after my go; updates `r2Key`, `sizeBytes`, `sha256`, purges old CDN URL.
- Paid content is unaffected (already per-user watermark in the reader).
- Downloads remain direct CDN 302s (no streaming through functions).
- Tests: footer text present on all pages, link annotation present, metadata set, page count unchanged, encrypted/corrupt PDFs are skipped with an admin warning.

## S3 — Preview + dual download
- **Cards:** desktop hover overlay with **Preview** and **Download**; touch devices show a small 👁 Preview icon next to the existing download icon. Download on the card stays a direct one-tap download.
- **Preview page** = the existing paper page `/[lang]/paper/[slug]` (one URL, good for SEO): above the fold title/chips/Download as now, then an embedded **pdf.js viewer** (`pdfjs-dist`, dynamic import, worker from our origin, renders pages progressively with lazy loading, page counter, zoom ±, fit-width; first page rendered within ~1 s on 4G), then a full-width **Download PDF** button **below the viewer** again, plus "Other parts" and "Practice this paper (MCQ)" links (S5).
- The viewer loads the branded file from `files.slbook.website` (CORS: allow `GET` from www/apex for the public bucket) — no function in between.
- Mobile: viewer height = viewport − header; pinch-zoom allowed; a sticky bottom bar with Download.
- Tests: viewer renders page 1 (Playwright, fixture PDF), Download buttons point to `/api/download/:id`.

## S4 — Compact subject page
- **Bulk download box** → a slim bar (one row, ~56px): "📦 Download ZIP" button + selected range summary; the full builder (presets, subjects, year range) opens in a bottom sheet (mobile) / popover (desktop). Not an accordion in the page flow; nothing pushes content down.
- **Subject title**: larger (28px mobile / 40px desktop), with the medium and level as small chips under it, and paper count.
- **Paper cards**: denser — cover 96px on phones (3–4 per row), one meta line (Part · size), type badge (Past Paper / Marking Scheme / Part I / Part II) as a coloured chip, 8px gaps; list view rows 52px. Target: ≥ 12 papers visible at 1440×900 and ≥ 9 at 390×844 without scrolling.
- Layout matrix must stay green (no overflow at 320, Tamil).

## S5 — MCQ Practice (central quiz engine)
### Data
- New model `McqSet { slug, level, subjectId, medium, year, paperId (ref past paper), title L3, durationSec (default 7200), questions:[{ n, text, options:[{key,text}], answer:key, explanation?, imageKey?, marks=1 }], status, practiceFree: true, createdAt }` — `answer` and `explanation` are **never sent** to the client before submit.
- Rich text: question/option/explanation are sanitized HTML (allow `b i sub sup br span table img` + KaTeX-compatible `\( … \)` text). Images uploaded alongside (public bucket `mcq/{setId}/…`).
### Upload (admin → MCQ Practice)
- Upload **JSON** (schema below, validated with Zod, line-precise errors) **or** a **standardized MCQ HTML** (the uniform template our `al-physics-mcq-standardizer` produces: questions with numbered options and a marked answer) → parser converts to the same JSON → admin sees a **preview table** (Q, options, answer, explanation, warnings like "Q17 has no answer") → Publish.
- Link to the past paper (dropdown), medium/year/subject auto-filled from it.
```json
{ "title": {"en":"2021 A/L Physics Part I","ta":"…","si":"…"},
  "durationSec": 7200,
  "questions": [ { "n": 1, "text": "…", "options": [{"key":"1","text":"…"},{"key":"2","text":"…"},{"key":"3","text":"…"},{"key":"4","text":"…"},{"key":"5","text":"…"}], "answer": "3", "explanation": "…", "image": "q1.png" } ] }
```
### Practice UI `/[lang]/practice/[slug]`
- Start screen: paper, 50 questions, 2:00:00, rules → **Start**.
- Sticky top bar: **countdown 2:00:00** (turns amber at 10 min, red at 2 min), answered count, Submit. Timer is computed from a server-issued `startedAt` (signed attempt token), so refresh/tab sleep doesn't cheat or reset; **auto-submit at 0**.
- One question per screen on phones (swipe/Next/Prev), question palette grid (answered / flagged / unanswered) as a sheet; desktop shows palette on the right. Flag for review. Answers saved to localStorage continuously (survive refresh).
- **Submit** (confirm if unanswered remain) → `POST /api/practice/[slug]/submit` (attempt token + answers; rate-limited) → server grades and returns results.
- **Results:** score (x/50, %), correct / wrong / unanswered counts, time used; question-by-question review: your answer (red if wrong), correct answer (green), explanation; filter "Wrong only"; Retry.
- Signed-in students: attempts saved (`McqAttempt {userId, setId, score, answers, startedAt, submittedAt}`) with history on the profile; anonymous users can practise too (results not saved) — **practice is free** (drives traffic); change via admin flag later if needed.
- Entry points: subject page third section tab **MCQ Practice** (next to Past Papers | Elaborations), paper page button "Practice this paper", home shortcut later.
- Tests: Zod schema, HTML parser on the 2021 standardized file, grading, timer auto-submit (fake clock), answers not in initial payload, layout matrix for practice pages.

## S6 — SEO: automatic, with recent years first
- Already exists: per-paper `generateMetadata`, JSON-LD, sitemap from DB, IndexNow. Verify every new upload/MCQ set gets them automatically, then add:
  - **Year hubs**: `/[lang]/al/past-papers/[year]`, `/[lang]/ol/past-papers/[year]`, `/[lang]/grade/[g]/[year]` — auto-created when ≥ 1 paper of that year exists; titles like *"2025 A/L Past Papers PDF — All Subjects, Tamil Medium"*; listed first in hubs/sitemap; internal links from home ("Latest: 2025 papers").
  - **Freshness**: `dateModified`/`datePublished` in JSON-LD, sitemap `lastmod` = real update time, "New" badge for papers < 60 days old.
  - **Title patterns** lead with year + level + subject + type + medium (+ "PDF", "marking scheme"), each unique; descriptions mention parts available, pages, and Practice/Elaboration if present.
  - MCQ practice pages: `Quiz` JSON-LD (no answers in markup), indexable.
  - On publish: IndexNow ping for paper + year hub + subject page; sitemap tag revalidated.
  - `src/config/seo.ts`: add the current and next exam years to keyword generators automatically from the data (no hard-coded year).
- Report: 3 example `<head>` outputs (paper, year hub, practice).

## S7 — Traffic spikes & performance
1. **Static first:** home, level, stream, subject (Past Papers section), paper pages, year hubs, practice start pages = ISR (revalidate 1 h + on-demand tags). Personal data only via the one batched `/api/me`. Check with `next build` output that these routes are static/ISR; list any that are dynamic and why.
2. **CDN:** PDFs, ZIPs, covers from R2 custom domains with `immutable` caching (already for free PDFs — verify bundles too via short presigned URLs); add Cloudflare cache rules on `files.slbook.website` (Cache Everything, Edge TTL 1 month). Search index JSON gets `s-maxage=3600, stale-while-revalidate=86400`.
3. **Rate limiting under load:** our limiter writes to MongoDB on every limited request — in a spike that adds DB load. Move hot public limits (free download, search index, practice submit) to **Vercel Firewall rate-limit rules** (configured in the dashboard; give me exact rules) and keep the Mongo limiter for auth/checkout/admin only. Add a short in-memory pre-check per instance.
4. **Hosting limits (owner decisions — report, don't change):** Vercel Hobby is non-commercial and capped (bandwidth, function invocations, 1 cron/day) → a store taking payments needs **Vercel Pro**. MongoDB Atlas **M0** (free) has connection and ops/sec caps → for exam season use at least a paid tier or a serverless instance; set `maxPoolSize` small (5) per function. Write `docs/scaling.md` with numbers (expected requests/day, which limit is hit first) and costs.
5. **Load test:** k6 (or autocannon) script against a **preview deployment** (never production): 200 → 1000 virtual users over 5 min on home, subject, paper, download redirect, search index; report p95 latency, error rate, function invocations, DB connections; fix the top bottleneck found.

## Prompt
```
Read CLAUDE.md and docs/18-mcq-practice-watermark-delete-preview-seo-scale.md fully (docs/13–17 for background). Go section by section S1 → S7: short plan, build, gate + layout matrix, commit (explicit paths, no .env*), push. Ask me before any production data change (S2 backfill, deletes) and before S7.5 load testing. For S7.4 just report. Start with S1.
```

# 15 — Admin Elaborations (priority), Admin mobile + UX, Performance, Instant Search

Owner request 06 Dec 2026 09:34. Supersedes docs/14 R4 where they differ. Order is fixed: **P1 → push → P2 → P3 → P4**. One commit per section, explicit paths (no `.env*`), gate + layout matrix after each, push after each.

## 0. State found
- Live: docs/13 B1, B2, B5 + docs/14 R0, R1, R2, R5 + `f78a91a` (307 gate, entitlement upsert). Migrations applied; Elaborations category exists in ta/si/en.
- **Not built:** docs/14 R4 (admin upload + finalize) and the `/api/elaborations/[id]/frame` endpoint → the viewer frame is empty. There is no Elaborations screen in admin.
- Admin mobile error: nothing in Vercel server logs → it's a **client-side** exception (reproduce in a browser at 390px and read the console).
- Auth logs show `State not found` / `State mismatch` on Google callbacks (05 Dec) → Google now reaches our callback, so the redirect URI looks fixed; re-test Google sign-in end-to-end on www.slbook.website (P2 check).

## P1 — Admin → Elaborations (TOP PRIORITY, push as soon as it works)

### P1.1 Screen
New admin nav item **Elaborations** → `/admin/elaborations` with two tabs:
| Tab | What's uploaded | Resource `format` |
|---|---|---|
| **Elaboration Books** | one HTML file (interactive notes; **no PDFs**) | `html-notes` |
| **Elaboration Videos** | animation HTML (**PC/responsive**, required) + **audio** (`.mp3`, `.m4a`, `.aac`, `.ogg`; required) + **Mobile HTML** (optional) | `html-video` |

List (per tab): filter by medium, level, subject, year; each row/card shows title, subject, year, medium, Paid/Free **switch**, price, published switch, Edit, Preview. The Paid/Free switch saves instantly (optimistic, audited, toast) — default **Paid** at creation, price default Rs 500.

### P1.2 Create / edit form (one screen, simple)
Medium → level → stream/grade → subject → year → related past paper (optional dropdown) → title (auto-generated from dictionary, editable) → Paid/Free + price → file dropzones → **Save & publish** / Save draft.
- Video tab: dropzone "Animation HTML (PC / responsive)" + dropzone "Audio (MP3/M4A)" + collapsible "Mobile HTML (optional)". Help text: *"If your HTML adapts to phones (like the 2021 Physics file with LAYOUT 'auto'), leave Mobile empty."*
- Uploads: presigned PUT to `ebook-private/uploads/tmp/` with progress bar, MB/s, retry, cancel. Limits: HTML ≤ 2 MB, audio ≤ 200 MB.
- Edit: replace any single file independently; toggle paid/free; unpublish; delete (soft).

### P1.3 Finalize (server) — as docs/14 R4
Validate type + magic bytes; HTML UTF-8, reject external `<script src>`, `<iframe>`, foreign `<form action>`, `fetch`/XHR to absolute URLs (list offending lines); replace the `<audio>`/`<source>` `src` with `{{AUDIO_URL}}` in both PC and Mobile HTML; read duration in JS (MP3 frames / MP4-M4A `mvhd`); store `elab/{id}/{sha8}/index.html`, `…/mobile.html` (if given), `…/audio.<ext>`; set `durationSec`; revalidate subject/teaser/sitemap; audit.

### P1.4 Frame endpoint + viewer (needed so uploads are usable)
`GET /api/elaborations/[id]/frame?view=auto|pc|mobile` exactly as docs/13 C3 (session → access [free or owned, device limit] → rate limit → inject presigned audio URL with TTL = duration + 20 min, watermark, copy/print blocking; CSP `sandbox allow-scripts`, Google Fonts allowed, `X-Frame-Options: SAMEORIGIN`, `no-store`, `noindex`). Viewer picks **mobile.html when the viewport is < 768px and a mobile file exists**, else index.html. Iframe `sandbox="allow-scripts"` (no `allow-same-origin`), fullscreen button, Save, related paper link.
Tests: anonymous 401, paid not-owned 403, free signed-in 200, owned 200, CSP present, placeholders replaced, mobile/pc selection.

**→ Commit + push immediately after P1 (two commits: admin screen+finalize, frame+viewer). Report the live URL of the admin screen.**

## P2 — Admin: mobile crash + simpler UX
1. Reproduce at 390×844 and 768×1024 (Playwright, signed-in admin via `E2E_ADMIN_COOKIE` env, read-only pages only) → report the exact console error and root cause → fix.
2. Simplify:
   - **Navigation:** desktop left sidebar, mobile bottom bar with 5 items: **Dashboard · Past Papers · Elaborations · Orders · Students**; everything else (Subjects, Categories, Sources, Presets, Dictionary, Audit) under **Settings**.
   - **Lists:** on < 768px render rows as cards (title, 2 meta lines, status chips, ⋯ menu) instead of wide tables; sticky filter bar; infinite "Load more".
   - **Past paper upload:** 3-step wizard (Details → File → Review) using the existing dependent dropdowns; bulk upload stays as an option.
   - Every mutation: instant pending state (button spinner within 50 ms), optimistic update where safe, toast with undo for paid/free and publish toggles.
3. Add `/admin/**` routes to a small admin layout test at 390 and 1280 (no overflow, no console errors).

## P3 — Performance (measure → fix → measure)
1. **Measure first** (report before changing): Atlas cluster **region** vs Vercel `sin1`; `Server-Timing` (db, r2, render) on subject page, elaborations section, admin lists, `/api/me`; TTFB and INP on production for `/ta`, a subject page, the elaborations section, `/admin/resources`; client JS per route.
2. **Fix** the top causes, expected candidates:
   - Atlas not in Singapore → move cluster (or tell me the steps) — every query pays the round trip.
   - Header `/api/me` + "Open in Library" + saved calls: batch into one request per page; cache 60 s client-side.
   - Use `<Link prefetch>` on all nav cards; `loading.tsx` skeletons on every dynamic route; `useTransition` + immediate pressed state on every button that awaits the network.
   - Admin: server-side pagination (50), projections + `.lean()`, indexes for every filter (`explain()`), no full-collection reads.
   - Remove remaining `force-dynamic` where the page could be ISR + a client island.
3. **Measure again**: before/after table (TTFB, LCP, INP, JS kB) for the same pages. Enable Vercel Speed Insights (free tier) so we see real-user numbers.

## P4 — Instant search
- **Where:** every page after language selection (`/[lang]/**`, not `/`):
  - **PC (≥ 1024px):** inside the header bar, right of the logo, max-width 420px.
  - **Mobile/tablet:** a 44px search field in the strip directly below the header, above the page content. Zero-scroll screens must still pass at 360×640 (level images shrink first).
- **Index:** `GET /api/search-index?lang=ta|si|en` → compact JSON of all **published** items: past papers, marking schemes, model/provincial/term papers, books, elaboration teasers, subjects, streams, grades. Fields: id, url, type, title (this lang + English), subject names (all 3 langs + Tanglish/Singlish keywords from `src/config/seo.ts`), level, stream, grade, term, year, part, medium. ISR 1 h + revalidate tag on publish. Target < 150 kB gzipped; loaded **on first focus** of the search box (not on page load).
- **Matching (client, instant, < 30 ms):** use `minisearch` (small) with prefix + fuzzy (1 edit) + field boosts (title > subject > year/grade/stream). Understands "physics 2021", "grade 7 maths term 2", "பௌதிகவியல் 2021", "bauthika vidyawa", "combined maths 2019 tamil".
- **Results:** dropdown (PC) / full-screen sheet (mobile) grouped **Past papers · Elaborations · Books · Subjects**, max 8 per group, each with type icon, year, medium chip; keyboard ↑↓ Enter Esc; recent searches (localStorage); "See all results" → `/[lang]/search?q=` (noindex). Empty state with suggestions.
- Accessibility: `role="combobox"`, `aria-expanded`, `aria-activedescendant`, labels in all 3 languages.
- Tests: index excludes drafts/archived; matching cases above; layout matrix still green.

## Prompt
```
Read CLAUDE.md and docs/15-admin-elaborations-perf-search.md fully (docs/13/14 for background). Do P1 first and PUSH as soon as P1 works (two commits), then report. Then continue with P2, P3 (report measurements before fixing), P4 — one commit per section, gate + layout matrix each time, push after each. No .env*, explicit paths.
```

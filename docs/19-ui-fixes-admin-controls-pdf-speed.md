# 19 — Profile popup, package box, hover, admin order/elaboration-PDF controls, PDF speed, MCQ shortcut

Owner request 09 Dec 2026. State: docs/18 S1–S5 live (`00f22d2`…`d7a4c5f`); **S6 (SEO) and S7 (scale) not done** — do them after this doc. Order: **T5 (speed) first**, then T1, T2, T3, T6, T4. Per item: plan → build → gate + layout matrix → commit (explicit paths, no `.env*`) → push. Ask before production data changes.

## 0. Measured on production (09 Dec, real browser)
| What | Result |
|---|---|
| Subject page `/ta/al/bio-maths/physics` | TTFB 89 ms, 46 papers 2015–2026 — page itself is fast |
| **PDF sizes** (23 listed) | **median 9.1 MB, max 136 MB, total 344 MB**; 2026 Physics = **28 MB for 26 pages** (image scans) |
| Paper page preview (pdf.js) | "Loading preview…" for ~20–25 s, then renders **all 26 canvases at once** |
| Download click → `/api/download/:id` 302 | 240–650 ms extra hop (function + Mongo rate-limit write) before the file even starts |
→ **The slowness is the file size**, not the site. A student on mobile data downloads 28–136 MB to see a paper. Compression + image previews fix both "preview" and "download".

## T5. Fast previews & downloads (do first)
1. **Compress every past-paper PDF** (pipeline, not manual):
   - Tool: Ghostscript (+ `qpdf` for linearization), run by a script in `tools/media` (like ffmpeg) — `npm run pdf:compress -- --dry-run|--apply [--id …]`. Install via `npm run media:install` (portable binaries) or winget; never on Vercel.
   - Settings: downsample images to **150 dpi** (200 dpi for pages with small text/figures if 150 looks blurry), JPEG q≈70, convert pages with no colour to grayscale, keep vector text untouched, `--linearize` (fast web view), keep fonts. Target **≤ 0.25 MB/page** (26 pages ≈ 3–6 MB). Skip if the result isn't ≥ 25% smaller.
   - Keep the original in the **private** bucket `originals/{id}/…`; replace the public object (new sha8 key → CDN-safe), update `sizeBytes/sha256/pages`, re-apply the S2 website footer, purge old URL.
   - Quality gate: render page 1 + a middle page before/after to PNG, put them side by side in `content-qa/compress/<slug>.png`; flag any file where text becomes unreadable (owner spot-checks a sample).
   - Dry-run report first: per file size before → after, pages, dpi chosen. **Wait for my go** before `--apply` on production.
   - New uploads: admin finalize marks PDFs > 8 MB `needsCompression`; a **GitHub Actions** workflow (ubuntu, ghostscript+qpdf installed, scheduled hourly + manual) runs `pdf:compress --pending --apply` with R2/Mongo secrets from repo secrets. Admin shows a "Compressing…" badge until done.
2. **Instant preview = page images, not pdf.js:**
   - The same job renders each page to **WebP 1000px wide (~60–150 KB)** + 480px thumbnail into the public bucket `previews/{id}/{sha8}/{n}.webp`; store `previewPages`.
   - Paper page shows page 1 immediately (`priority`, explicit width/height → no CLS), the rest `loading="lazy"` as you scroll; tap/click → full-screen zoom (pinch on phones). Page counter.
   - pdf.js stays only as fallback when previews aren't ready yet, and then renders **lazily per page** (IntersectionObserver) with range requests (`disableAutoFetch`, `rangeChunkSize 256 KB`) — not all 26 canvases at once.
3. **Download without the extra hop:**
   - Card/page Download buttons link **directly** to the CDN file `https://files.slbook.website/<key>` (object stored with `Content-Disposition: attachment; filename="SL-Book_<slug>.pdf"` so it downloads instead of opening). Count downloads with `navigator.sendBeacon('/api/download-count', id)` (fire-and-forget, rate-limited, never blocks).
   - Keep `/api/download/:id` working (old links/ZIPs) but it's no longer on the hot path.
   - Show the (new) size on every Download button.
4. **CDN:** Cloudflare cache rule on `files.slbook.website` (Cache Everything, Edge TTL 1 month, respect `immutable`), verify `cf-cache-status: HIT` on the second request; `Accept-Ranges` + CORS for `GET`/`HEAD` from www/apex with `Range` allowed and `Content-Range, Accept-Ranges, Content-Length` exposed.
5. **Measure after** (same paper): preview first page visible < 1.5 s on simulated 4G; download start < 300 ms; file size; report a before/after table.

## T1. Mobile: profile popup cut off
- Below 640px the profile menu opens as a **bottom sheet** (full width, safe-area padding, max-height 80dvh, scrollable, drag-to-close/backdrop tap/Esc), not an anchored popover.
- ≥ 640px popover anchored to the button but **clamped inside the viewport** (8px margin; flips/shift like Floating UI — implement with CSS `position: fixed` + measured `left = clamp(8, btnRight − width, vw − width − 8)`).
- Add the open menu to the layout matrix at 320/360/390 (all 3 languages, long names): fully inside viewport, no horizontal scroll.

## T2. PC: package (ZIP) box smaller, subject buttons bigger
- Desktop package UI = a slim inline bar (≤ 64px) with **Download ZIP** button; the builder opens in a **popover ≤ 420px wide** (anchored, clamped) — never a half-screen panel. Presets as chips, subject checkboxes in 2 columns, year range on one row, Turnstile + button at the bottom; interactive (chip toggle animation, live "N files · X MB" counter using the new compressed sizes).
- Subject buttons/cards on stream & level pages: min-height 72px, name 17–18px semibold, icon 28px, hover lift; keep 2–4 columns responsive; layout matrix green.

## T3. Paper card hover
- Hover overlay shows **only "Preview"** (remove the overlay Download — the card already has Download below).
- Animation: card **pops forward** — `transform: translateY(-4px) scale(1.03)`, deeper shadow, 180 ms `cubic-bezier(.2,.8,.2,1)`; the Preview pill slides up 6px + fades in; cover gets a subtle brightness lift. Keyboard focus shows the same state. `@media (hover:hover)` only; touch devices keep the small 👁 icon; reduced-motion → no transform.

## T6. Home: MCQ Practice shortcut
- On `/[lang]` add **MCQ Practice** to the shortcut group (now: A/L Past Papers, O/L Past Papers, Elaboration Books, Elaboration Videos) → 5 items: desktop one row, phones 2+3 / 3+2 compact grid; distinct colour (teal) + ⏱ icon; same hover/press motion.
- Target: `/[lang]/practice` hub (all published MCQ sets for that medium grouped by level → subject → year, newest first; "Start" buttons). Create the hub if it doesn't exist. Zero-scroll on `/[lang]` at 360×640 must still pass.

## T4. Admin controls
### Orders (`/admin/orders`)
- List: search (order ID, email, phone), filters (status, date range, item), sort; mobile cards.
- Actions per order (all audited, confirm modal, reason required where noted):
  - **Mark as Paid (manual)** — only for PENDING/FAILED, requires PayHere **payment ID** + reason; creates/re-activates the entitlement (upsert) and sends the receipt. (For bank transfers / PayHere notify failures.)
  - **Cancel** (PENDING → CANCELLED).
  - **Refund / Revoke / Grant / Resend receipt** (existing).
  - **Delete** — only for PENDING, CANCELLED, FAILED with no entitlement; PAID orders can't be deleted (accounting) — show why. Bulk "Delete stale pending older than 7 days".
  - Export CSV (filtered list).
- Order detail: timeline (created, notify calls with sigValid, paid, refunds), buyer, items, entitlement status.
### Elaboration PDFs (`/admin/elaborations` → third tab **Elaboration PDFs**)
- List the `format: "pdf"` elaborations (migrated elaboration-books + new uploads): title, subject, year, medium, Paid/Free switch, price, **Publish / Unpublish** switch, Edit, Preview, **Delete**.
- Upload/replace PDF → existing paid page-image pipeline (pages rendered for the Library reader) + T5 compression.
- Delete: same as docs/18 S1 hard delete (DB + all R2 objects incl. rendered pages, originals, previews) but **blocked while any active entitlement exists** (show count; offer "Unpublish" instead, or revoke + refund first).
- Bulk publish/unpublish/delete with the same rules.

## Then
Continue docs/18 **S6 (SEO)** and **S7 (scale)** — S7.4 report must now include storage/bandwidth with compressed sizes.

## Prompt
```
Read CLAUDE.md and docs/19-ui-fixes-admin-controls-pdf-speed.md fully (docs/18 for background). Start with T5: post the compression DRY-RUN report (all past-paper PDFs: before → after size, dpi, pages, quality-check images) and wait for my "go" before applying on production; build the preview-image pipeline, direct CDN downloads and CDN/CORS rules in parallel. Then T1, T2, T3, T6, T4 — one commit each, gate + layout matrix, push after each. Then docs/18 S6 and S7.
```

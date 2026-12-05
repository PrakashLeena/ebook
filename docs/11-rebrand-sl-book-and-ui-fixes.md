# 11 — Rebrand to "SL Book" + Layout/UI Fixes + Login Fix

Owner request 05 Dec 2026, reviewed against the live site (www.slbook.website) at 360×740 and 1440×900.
Build as **one phase (11)** but commit in small steps (one commit per section). All existing flows, APIs, security and SEO logic stay as they are.

---

## 0. Findings from the live site (evidence)

| # | Problem seen | Where |
|---|---|---|
| F1 | Google sign-in fails with **`Error 400: redirect_uri_mismatch`** ("Access blocked: This app's request is invalid"). The app sends the correct `redirect_uri=https://www.slbook.website/api/auth/callback/google`; it is **missing from the Google Cloud OAuth client** (client id starting `179690…`). **Not a code bug** — owner fixes in Google Console (see §8). | `/admin/login`, `/[lang]/login` |
| F2 | Subject cards at 360px use 2 columns: Tamil names overflow the card, are cut off (`பௌதிகவியல்`, `இரசாயனவியல்`, `தகவல் தொடர்பாடல் தொழில்நுட்பம்`), the chevron overlaps the text, and the page scrolls horizontally (document width > viewport). | `/ta/al/bio-maths` and all subject lists |
| F3 | Single-year range shows "2022–2022". | subject cards |
| F4 | Books cards have a transparent background over the photo → text washed out and hard to read; cards look empty/cluttered. | `/[lang]/books` |
| F5 | Header: logo is tiny, sits in a separate "hero strip" card; on some desktop widths the logo is under/too close to the red margin line; tagline not aligned with logo. | all pages, desktop |
| F6 | Footer shows "ANNEK உருவாக்கியது" text + a large ANNEK logo. | footer |
| F7 | Language cards use standalone glyphs (அ / A / අ) that look awkward. | `/` |

---

## 1. Rebrand "e-book" → "SL Book"

### 1.1 Name everywhere
Brand string is **`SL Book`** (Latin script in all three languages — it's a brand). Replace user-facing "e-book" / "eBook" / "E-BOOK" in:
- `src/config/site.ts` (single source: `SITE_NAME = "SL Book"`) — everything else must import it.
- Metadata: title template `%s · SL Book`, default titles/descriptions (ta/en/si), `applicationName`, OpenGraph `siteName`, Twitter, `manifest.ts` (`name: "SL Book"`, `short_name: "SL Book"`).
- JSON-LD `EducationalOrganization.name`, `WebSite.name`, `Book.publisher`/`provider`.
- UI strings in `src/shared/i18n/ui.ts` (all languages), header `alt`, footer, 404 pages, forbidden page, admin panel title ("SL Book Admin").
- Legal text `src/content/legal.ts` (brand name only; business name stays **Annek**), contact page.
- Emails: receipt + OTP templates, subject lines; ZIP `README.txt` and ZIP root folder prefix (`SL-Book_…`); download `fileName` prefix (`SL-Book_<slug>.pdf`).
- **Library watermark text** (web + mobile) "… · SL Book".
- Mobile: `mobile/app.json` `name: "SL Book"` (keep `slug`, `scheme`, bundle id unchanged), splash/strings.
- Dynamic OG images (`opengraph-image.tsx`) and `public/og/default.png` (regenerate with new logo).
- Do **not** change: URL paths, slugs, DB field names, cookie names, bundle id `tech.annek.ebook`, env var names.
- Grep check at the end: no user-visible `e-book`, `eBook`, `E-BOOK` left (code identifiers may stay).

### 1.2 Logo assets (source: `public/logo.jpg`, 2752×1536, 2.4 MB, off-white background)
Process with `scripts/optimize-images.ts` (sharp), then **move `public/logo.jpg` out of `public/`** (it would be served publicly at 2.4 MB) to `assets-src/brand/sl-book-logo.jpg` (not deployed):
| Output | Spec |
|---|---|
| `public/brand/sl-book.webp` + `.png` | trim the large empty margins, make the background **transparent** (remove near-white; check anti-aliased edges), widths 240 / 480 / 960 |
| `public/brand/sl-book-mark.webp` + `.png` | square crop of the illustration only (library + open book), transparent |
| Icons | regenerate `src/app/icon.png` (512), `apple-icon.png` (180), `favicon.ico` (16/32/48), manifest icons 192/512 + maskable from the **mark** |
| `public/og/default.png` | 1200×630, new logo on the background photo with overlay |
Delete the old `public/brand/logo.*`. Update all references.

---

## 2. Header (all pages) — fixes F5

One header bar, no separate "hero strip" card:
```
Desktop (≥1024):  [content container, same max-width & padding as page content]
  [←]  [SL Book logo 44px tall] │ இலவச வினாத்தாள்கள் & நூல்கள்            [த | EN | සි]
Mobile (<640):     [←] [logo 34px tall]                                     [த|EN|සි]
```
- Header content lives inside the **same container** as the page (`max-w-[1536px] mx-auto px-4 lg:px-8`), so the logo lines up with the content and never touches the red margin line. The margin line stays decorative at the viewport edge and must have ≥ 24px clearance from the logo at every width ≥ 1024 (test 1024, 1280, 1440, 1920).
- Logo + tagline are one flex group: `items-center gap-3`; a 1px vertical divider between them; tagline 15–16px, `text-ink-2`, single line, vertically centred on the logo; tagline hidden below `md`.
- Back button hidden on `/`. Language switch unchanged.
- Remove the old hero strip from `/` and `/[lang]`; if a tagline is still wanted there, it is the header tagline.
- Zero-scroll rule on primary screens must still pass at 360×640 in all languages.

---

## 3. Global layout & overflow fixes — MAIN PRIORITY (F2, F3)

### 3.1 Rules for every card/list component
- Grid/flex children: `min-w-0`; grid tracks `grid-template-columns: repeat(N, minmax(0, 1fr))`.
- Text: `overflow-wrap: anywhere` for Tamil/Sinhala names; **never** `white-space: nowrap` on subject/paper names; clamp to 2–3 lines only where a full title exists elsewhere (and set `title` attr).
- Icons/chevrons are separate flex items (`shrink-0`), never absolutely positioned over text.
- No fixed widths in px on text containers.

### 3.2 Subject cards
- **< 640px: single column, row layout** — `[icon 40px] [name (wraps, up to 3 lines) + meta line] [chevron]`, min-height 64px.
- 640–1023: 2 columns; 1024–1279: 3; ≥1280: 4 (5 only ≥1536 and only if names fit — verify Tamil).
- Meta line: "5 papers · 2017–2023"; single year → "2022"; 0 papers → muted "Coming soon", card de-emphasised and sorted after subjects with papers.
- Same fixes for O/L subject lists, grade subject lists, past-paper hubs, and paper cards (paper card text cover must not overflow: subject name wraps inside the cover).

### 3.3 Navigation alignment
- Breadcrumbs: single line, truncate **middle** items with ellipsis, never wrap under the header; aligned to the content container.
- Stream cards (5) keep their design (owner request) — only fix internal alignment/overflow.
- Tabs/chip rows: horizontally scrollable with edge fade, no wrapping that pushes content; active item scrolled into view.
- Package builder: checkboxes 1 column < 400px, 2 columns above; long Tamil subject names wrap.

### 3.4 Automated guard (must be added)
Playwright test `tests/e2e/layout.spec.ts` for widths **320, 360, 390, 768, 1024, 1280, 1440** × languages **ta, si, en** × routes: `/`, `/[lang]`, `/[lang]/al`, `/[lang]/al/bio-maths`, `/[lang]/al/bio-maths/physics`, `/[lang]/ol`, `/[lang]/grade/7`, `/[lang]/grade/7/maths`, `/[lang]/al/past-papers`, `/[lang]/books`, a book page, a paper page, `/[lang]/terms`:
1. `document.scrollingElement.scrollWidth <= innerWidth` (no horizontal scroll);
2. no text element whose right edge exceeds its card/parent's right edge (+2px);
3. zero-scroll screens: `scrollHeight <= innerHeight` at 360×640.
Report a pass/fail matrix. Run it in CI.

---

## 4. Books section redesign (F4)

### 4.1 Books list `/[lang]/books`
- Solid cards: white background (no transparency), 1px border, soft shadow, hover lift (pointer devices only).
- Card: cover 3:4 (real thumbnail if present, else a **text cover** variant of `PaperCover` with a gold "BOOK" ribbon: subject, title, medium) → title (max 2 lines, `title` attr) → meta "Physics · English Medium · 148 pages" → bottom row: price badge (bold, LKR) + primary button **Buy** (or **Open in Library** if owned).
- Grid: 2 columns at 320–639 (min card width 148px), 3 at 640+, 4 at 1024+, 5 at 1440+.
- Filter bar (sticky under header on mobile): Level chips (All · A/L · O/L · Grades) + Subject select + Medium is the page language; search box (title contains, debounced 250ms, client-side for ≤ 200 items); sort (Newest / Price low→high). Clear-filters link. Empty state with friendly text + link to free past papers.
- Section heading + one-line intro ("Read in your SL Book Library on web and app. Watermarked, no downloads.").
- PayHere banner stays at the bottom, inside a white rounded pill, max height 40px.

### 4.2 Book detail `/[lang]/books/[slug]`
- Desktop: two columns — cover (max 320px) left; right: title, chips (level, subject, medium, pages), price, **Buy** button, "What you get" list (Read on web + app · Watermarked to you · Up to 2 devices · Refund if unopened within 7 days → link to policy), description.
- Mobile: cover (max 220px) centred, details below, **sticky bottom bar** with price + Buy.
- Related books (same subject/level) row at the end.

---

## 5. Footer (F6)
- Replace the "ANNEK உருவாக்கியது / Developed by ANNEK" text with: **`Developed by`** (English in all languages) + **ANNEK logo only**, no separate "ANNEK" word.
- ANNEK logo height **16px** (max 18px), `width: auto`, link to `https://annek.tech` (`rel="noopener"`, `aria-label="ANNEK"`), aligned on the text baseline.
- Rest of footer unchanged (links, business line, not-affiliated line). Tighten vertical spacing so the footer is compact.

---

## 6. Language selection page `/` (F7)
- Remove the standalone glyph circles (அ / A / අ).
- Card content: native name large (**தமிழ்** / **English** / **සිංහල**, 26–30px semibold) + subtitle (Tamil Medium / English Medium / Sinhala Medium, 14px) + right-side arrow chip.
- Interaction: 4px coloured left accent (Tamil maroon, English navy, Sinhala gold), hover → lift + accent widens to 6px + arrow slides 4px; press → scale .98; focus ring; reduced-motion respected.
- Keep layout, zero-scroll and the A/L / O/L shortcut row.

---

## 7. Acceptance
- Screenshots (360×740 and 1440×900): `/`, `/ta`, `/ta/al/bio-maths`, `/si/ol`, `/en/books`, one book page, footer close-up, header at 1024 and 1440.
- Layout matrix from §3.4 all green.
- Lighthouse (production, Incognito) `/` and `/en/books`: Performance ≥ 90, Accessibility 100.
- Grep shows no user-visible "e-book"/"eBook".
- Lint, check:trusted, typecheck, test, build pass.

---

## 8. Login fix — owner actions (F1, not code)

**Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID (the one whose ID starts with `179690`):**
- Authorized JavaScript origins: `https://www.slbook.website`, `https://slbook.website`
- Authorized redirect URIs (exact, no trailing slash):
  - `https://www.slbook.website/api/auth/callback/google`
  - `http://localhost:3000/api/auth/callback/google`
- Save; changes can take 5 minutes to a few hours to apply.

**OAuth consent screen / Google Auth Platform:**
- App name **SL Book**, logo (mark), support email, home page `https://www.slbook.website`, privacy `https://www.slbook.website/en/privacy`, terms `https://www.slbook.website/en/terms`, authorized domain `slbook.website`.
- **Audience → Publishing status: "In production"**. In "Testing", only listed test users can sign in and students get "Access blocked". Scopes are only `openid email profile`, so no Google verification review is needed.

**Student email-code login** needs Resend domain `slbook.website` **Verified**; then set Vercel `EMAIL_FROM="SL Book <no-reply@slbook.website>"` and redeploy.

**Admin login** additionally requires the Google account's email to be in `ADMIN_EMAILS` on Vercel.

---

## Paste-ready prompt
```
Read CLAUDE.md and docs/11-rebrand-sl-book-and-ui-fixes.md fully (findings in §0 come from the live site).
Post a short plan (files you'll touch per section, logo processing approach), then implement §1–§6 in order, one commit per section, explicit file paths only (no .env*).
Add the §3.4 Playwright layout matrix to CI and make it pass. Run §7 and report screenshots, the matrix, Lighthouse numbers and the grep result.
§8 is for me (Google Console) — just remind me at the end if login still fails after deploy.
Push to main.
```

# 10 — UI v3, Performance, Branding, Student Accounts, Protected E-Library, Mobile App

Reviewed & corrected version of the owner's request (01 Dec 2026). Build in **4 phases (10A → 10D)**.
Each phase: Claude Code first posts a short plan + confirms file paths, **waits for "go"**, then builds.

---

## 0. Decisions & corrections (read first)

| # | Request | Decision | Why |
|---|---|---|---|
| 1 | Student accounts + paid PDFs only in an in-app reader | **Reverses the guest-checkout design** (Phase "guest checkout"). Buying now requires a student account. Free past papers stay **no-login, downloadable** | A library needs an identity to attach purchases to |
| 2 | Auth for students | **Extend the existing Better Auth** (already used for admin). Students sign in with **Google** (primary) + **email OTP**. No Firebase | One user DB, one session system, roles already exist, Better Auth has an official Expo plugin for the mobile app. Firebase would add a second user store to keep in sync |
| 3 | Block screenshots/recording on web | **Not technically possible in a browser.** Web gets *deterrence*: canvas rendering, per-user watermark baked into every rendered page, no PDF ever sent, print/copy/right-click blocked, page-rate limits, device limit. Real blocking only in the mobile app (Android `FLAG_SECURE`; iOS hides content during screen recording) | Be honest with buyers and with ourselves |
| 4 | "No PDF downloads" for paid items | Paid PDFs are **never sent to any client again**. Pages are pre-rendered to images at upload and streamed one page at a time to entitled users | A PDF in the browser = a downloadable PDF, whatever the UI hides |
| 5 | Mobile app mirrors everything incl. payments | **No purchasing inside the mobile app.** Students buy on the website; purchases appear in the app's library (Kindle model) | Apple App Store & Google Play require their own in-app billing (15–30% fee) for digital content bought inside apps; PayHere inside the app risks rejection/removal. Re-check current store policy before publishing |
| 6 | Lighthouse report: "add COOP `same-origin`" | **Keep `same-origin-allow-popups`** | `same-origin` breaks the PayHere popup |
| 7 | Lighthouse report: "nonce-based CSP" | **Don't** | Nonces force every page to render dynamically → loses static/ISR speed. Current CSP is acceptable |
| 8 | Lighthouse report: "missing HSTS / X-Frame-Options" | Already set (Phase 1). Verify, don't duplicate | Report was generated with browser extensions active and on a preview URL |
| 9 | Lighthouse SEO 69 | Caused by Vercel **preview** URL `noindex`. Always audit `https://ebook-bay-two.vercel.app` (production) in Incognito | Not a code bug |
| 10 | Global background image | Use it, but behind a **readability overlay** and optimised hard (≤ 150 KB desktop / ≤ 70 KB mobile) | It's a busy photo; text must stay readable and fast |
| 11 | ANNEK logo in footer | Logo has **white "AnneK" text** → footer band must be **dark (navy)** | Invisible on a light footer |
| 12 | Website logo | Supplied as JPEG on a grey background → produce a **transparent PNG/WebP** (and ideally SVG later) | A grey box around the logo looks cheap |

⚠️ **Owner to confirm:** the background photo (Jaffna Public Library) — is it your own photo or licensed for commercial use? If not, replace it before launch.

---

## Phase 10A — UI v3 + Branding + Metadata

### 10A.1 Assets (confirm these paths, then move into `public/` and delete originals from the repo root)
| Source (repo root) | Output |
|---|---|
| `website logo.jpeg` (1280×714, grey bg) | `public/brand/logo.webp` + `logo.png` (transparent bg via background removal; check edges), heights 40/80 px for header; square mark crop (library+book only) for icons |
| ↳ icon set | `src/app/icon.png` (512), `src/app/apple-icon.png` (180), `src/app/favicon.ico` (16/32/48), manifest icons 192/512 + maskable |
| `UI background image.jpg` (2048×1365, 1 MB) | `public/images/bg/library-{828,1280,1920}.{avif,webp}` (≤ 70 / 110 / 150 KB) |
| `Annek company logo/logo.png` (468×217 RGBA) | `public/brand/annek.webp` (+ png), 32–40 px tall in footer |
| `Annek company logo/og-image.png` | **Do not** use as the site's OG image (it's ANNEK's). Generate a new site OG image `public/og/default.png` (1200×630): e-book logo on the background photo with overlay |
| `lighthouse_audit_report.md` | Move to `docs/audits/2026-11-30-lighthouse.md` |

Extend `scripts/optimize-images.ts` for all of the above.

### 10A.2 Global background
- One fixed layer: `<div aria-hidden class="fixed inset-0 -z-10">` with `<picture>`/`image-set()` → **not** `background-attachment: fixed` (janky on iOS/Android).
- Overlay: content pages `rgba(250,247,240,.90)`; landing `/` and `/[lang]` `rgba(250,247,240,.72)` + `backdrop-blur` only behind cards. Text contrast ≥ 4.5:1 everywhere (test).
- Not the LCP: `fetchpriority="low"`, `decoding="async"`; LCP must remain a card/heading.
- `prefers-reduced-data` / `Save-Data` header → skip the photo, use plain paper colour.

### 10A.3 Medium cards (`/`) — premium redesign, layout unchanged
- Card: glass-paper surface (white 85% + 1px border + soft shadow), large native glyph (அ / A / අ) as a 120px watermark at 8% opacity behind the name, name in 28–32px semibold, "Tamil Medium" subtitle, arrow chip.
- Interaction: hover → lift 4px, gradient border (navy→gold) fades in, light "sheen" sweep (CSS `::after` translate, 600 ms, once); press → scale .98; keyboard focus ring visible. Reduced-motion: no sheen/lift.
- Colours per medium as subtle accent only (Tamil = maroon, English = navy, Sinhala = gold).

### 10A.4 Shortcuts: A/L & O/L Past Papers
- **New hub pages** (also strong SEO targets): `/[lang]/al/past-papers`, `/[lang]/ol/past-papers` → grid of all subjects (paper cards) with "latest years" chips (e.g. 2024 · 2023 · 2022) linking to paper pages.
- On `/`: a slim row under the medium cards: **[⚡ A/L Past Papers] [⚡ O/L Past Papers]**. If a medium is remembered (cookie `ebook_lang`, set whenever a `[lang]` page is visited) → go straight to `/{lang}/al/past-papers`; otherwise open a small inline 3-button medium picker (no modal library, no new page).
- On `/[lang]` (level selection): same two shortcut buttons above the level cards, already language-specific.
- Must not break the zero-scroll rule on 360×640 (shortcut row ≤ 44px; level images shrink first).

### 10A.5 Full-width card grid (subjects & papers)
- Stream selection page (5 boxes) **unchanged**.
- Subject lists (`/[lang]/al/[stream]`, `/[lang]/ol`, `/[lang]/grade/[g]`, hubs) and paper lists (subject/category pages): container `max-w-[1536px] mx-auto px-4 lg:px-8`, grid `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 lg:gap-4`.
- Card base = existing Elaboration Book card, ~15% smaller.
- **Subject card:** icon tile + subject name + "34 papers · 2010–2024" + navy top stripe.
- **Paper card:** the text cover (10A.6) + below it: part/size + one-tap Download icon (free) or price + Buy (paid). Title links to the paper page.
- Visual distinction: subject cards = horizontal stripe + icon; paper cards = portrait "document" cover with folded corner + ruled lines.

### 10A.6 Text-based paper cover (replaces image previews for past papers)
Component `PaperCover` (pure CSS/HTML, server component, 3:4 portrait, ruled-paper background, red margin line):
```
Physics                ← 1. subject   — 18–22px, 800 weight, ink navy  #1B2A4A
2023                   ← 2. year      — 28–32px, 800 weight, margin red #C8372D
Marking Scheme         ← 3. type      — 13–14px, 700, teal #2F6B5E (Past Paper / Part I/II)
                                         or amber #B7791F (Marking Scheme / Answers)
TAMIL MEDIUM           ← 4. medium    — 11–12px, 600, letter-spaced, slate #4A5875
```
- Localized strings from the dictionary; long Tamil names wrap (max 3 lines), never truncate the subject.
- Hover: slight tilt (`rotate(-1deg)`) + shadow; focus visible.
- Use the same layout for the paper page hero and for a dynamic `opengraph-image.tsx` per paper (replaces thumbnail OG for papers). Books keep their real cover thumbnails.
- Stop generating page-1 thumbnails for free past papers (keep for books).

### 10A.7 Header, footer, metadata
- Header: logo (40px tall, links to `/` or `/{lang}`), language switch as now. `alt="e-book"`.
- Footer (dark navy band, all pages): links (Contact · Terms · Privacy · Refund) · not-affiliated line (ta/en/si) · **"Developed by ANNEK"** + ANNEK logo → `https://annek.tech` (`rel="noopener"`, opens same tab).
- Metadata: root `metadataBase`, title template `%s · e-book`, default description (3 langs), `viewport` + `themeColor` (#1B2A4A), icons from 10A.1, `manifest.ts` (name "e-book", short_name "e-book", start_url "/", display "standalone", theme/background colours), default OG/Twitter image `public/og/default.png`, `applicationName`, `formatDetection: { telephone: false }`.

### 10A.8 Acceptance
Screenshots (360×640, 390×844, 1440×900) of `/`, `/ta`, `/si/al/bio-maths`, `/en/al/past-papers`, a subject paper list, a paper page, footer. Zero-scroll still passes on primary screens (3 langs). Contrast check on background pages. Lighthouse (production URL, Incognito) for `/` and `/en`.

---

## Phase 10B — Performance & Lighthouse fixes

### 10B.1 Measure before fixing (report numbers first)
1. **Region check:** Vercel functions run in `sin1` (Singapore). Report the MongoDB Atlas cluster region. If it isn't Singapore (or Mumbai), every DB call pays ~100–250 ms per round trip → biggest likely cause of "lag". Recommend migrating the Atlas cluster to `ap-southeast-1` or pinning functions to the region nearest Atlas.
2. Add `Server-Timing` headers (db, r2, render) to admin API routes and `/api/download`, `/api/package`, `/api/checkout`; log p50/p95 for a few real clicks.
3. Admin: React Profiler on resources list + upload form; count re-renders per keystroke.
4. Report the top 5 causes with evidence, **then** fix.

### 10B.2 Known fixes to apply
- **LCP:** remove `loading="lazy"` from above-the-fold level images; first visible card image `priority`/`fetchPriority="high"`.
- **Client JS:** audit every `"use client"`; move non-interactive parts to server components; `next/dynamic` for package builder, admin editors, pdf.js; no heavy work in initial `useEffect`.
- **browserslist** (modern targets from the report) to drop ~14 KB polyfills — verify Android Chrome ≥ 100 / iOS Safari ≥ 15 still work.
- Try `experimental.inlineCss` — keep only if Lighthouse improves.
- **Click lag:** `useTransition` + optimistic UI for admin toggles/publish; disable buttons with spinner instantly; debounce admin search 250 ms; paginate/limit queries + `.lean()` + projections; ensure indexes cover every admin filter (`explain()` check); reuse the cached Mongo connection; avoid revalidating dozens of tags per action (batch).
- Mongo DNS: the SRV-lookup retry stays; if Atlas region changes, update `MONGODB_URI`.
- Keep: HSTS, X-Frame-Options, `frame-ancestors 'none'`, COOP `same-origin-allow-popups`, current CSP (see §0).

### 10B.3 Acceptance
Production URL, Incognito, mobile: Performance ≥ 90, Accessibility 100, Best Practices 100, SEO 100 on `/`, `/en`, one subject page, one paper page. Admin: publish/toggle visibly responds < 100 ms (optimistic) and completes < 1 s p95. Before/after table in the summary.

---

## Phase 10C — Student accounts + Protected E-Library (web)

### 10C.1 Auth (extend Better Auth)
- Roles: `STUDENT` (new default for public sign-ups), `ADMIN`. Admin restrictions unchanged (admin login still only `ADMIN_EMAILS`, 12-h freshness).
- Student sign-in at `/[lang]/login`: **Google** (primary) + **email OTP** (Turnstile before send). Requires Resend **domain verification** before launch (otherwise OTP only reaches the owner's email).
- Profile `/[lang]/account`: name, email, preferred medium, grade/level (optional), "My Library", active devices (sign out a device), delete account.
- **Device limit:** max **2 active sessions** per student for library access; signing in on a 3rd device signs out the oldest. Shown in the account page.
- Free past papers: still no login.

### 10C.2 Purchases → entitlements per user
- Checkout requires a student session again (redirect to login with `?next=`). Guest form removed; PayHere fields filled from the profile (phone asked once, stored).
- `Entitlement { userId, resourceId, orderId, revoked }` (userId back; orderId kept). Existing guest orders: migration script attaches them to a user with the same email when that user signs up.
- Remove paid **download** routes and emailed download links. Receipt email now says "Open in your Library" → `/[lang]/library`.
- Admin refund/revoke/grant work on user entitlements.

### 10C.3 Pre-rendered pages (no PDF to clients)
- New Resource fields: `pageCount`, `pagesPrefix` (private bucket `pages/{resourceId}/{sha8}/`), `pagesReady: boolean`, `pageWidths: [800, 1400]`.
- **At admin upload/publish of a paid item:** the admin browser renders every page with `pdfjs-dist` (lazy-loaded, admin only) at 800 px and 1400 px wide → WebP (quality ~0.8) → presigned PUTs (parallel 4) → finalize. Progress UI per page. A paid item cannot be published until `pagesReady`.
- **Backfill** existing paid items: `npm run pages:backfill` (Node, `pdfjs-dist` + `@napi-rs/canvas`), idempotent.
- The original PDF stays in the private bucket for re-rendering only; no route serves it.

### 10C.4 Reader API
`GET /api/library/{resourceId}/pages/{n}?w=800|1400`
1. Session (cookie on web, bearer token from Better Auth Expo plugin on mobile) → role STUDENT/ADMIN.
2. Entitlement exists & not revoked (from session userId — never from params).
3. Device/session is within the 2-device limit.
4. Rate limit: 60 pages / 5 min and 600 pages / day per user (+ per IP); exceeding → 429 + audit (possible scraping).
5. Stream the WebP bytes from R2 through the function (no presigned URL to leak) with `Cache-Control: private, no-store`, `Content-Disposition: inline`, `X-Robots-Tag: noindex`.
Plus `GET /api/library` (my items) and `GET /api/library/{id}` (meta: title, pageCount, lastReadPage) and `POST /api/library/{id}/progress`.

### 10C.5 Web reader `/[lang]/library` and `/[lang]/library/[resourceId]`
- Library grid of owned items (cover, title, progress bar, "Continue p. 37").
- Reader: page images drawn into **`<canvas>`** (never `<img src>`), prefetch next 2 pages, pinch/scroll zoom, page jump, dark mode, resume position.
- **Watermark drawn into the same canvas** after the page: diagonal tiled text `name · email · order ID · date` at ~10% opacity + a corner stamp at ~35% → appears in any screenshot/photo, traceable.
- Deterrence: `contextmenu` blocked, `user-select: none`, block Ctrl/Cmd + S / P / C / A shortcuts, `@media print { body * { display:none } body::after { content:"Printing is disabled" } }`, no `draggable`. Optional **blur on `visibilitychange`/window blur** (default ON, toggle in config — note it can annoy users).
- Honest UI copy: "This book is licensed to {name}. Pages are watermarked."
- `noindex` on all library routes.

### 10C.6 Acceptance
Anonymous / non-owner / revoked → 401/403 on page API; owner reads pages; 3rd device signs out the oldest; rate limit triggers; no request anywhere returns `application/pdf` for a paid item (scan network log); print shows blank; watermark visible in a screenshot; admin publish of a paid book blocked until pages are rendered; guest-order migration works; all old paid download routes return 410.

---

## Phase 10D — Mobile app (`mobile/`)

### 10D.1 Stack
- **Expo (React Native) + TypeScript + Expo Router**, EAS Build. One codebase → Android + iOS.
- Shared code: move pure modules (dictionary, labels, locales, ui strings, Zod schemas, resource types, `resourceUrl`) into `src/shared/` (no `server-only`, no Next imports). Web keeps importing them via `@/shared/*`; mobile reads them via Metro `watchFolders: [".."]` + a `@shared/*` alias. Mobile folder excluded from the web's tsconfig/eslint/Vercel build.
- Same backend: the existing Next.js API on Vercel. Add read-only JSON endpoints for the catalog under `/api/v1/` (levels, streams, subjects, categories, paper lists, paper detail, hubs) — cached (`s-maxage=3600, stale-while-revalidate`), Zod-validated, rate-limited.
- Auth: Better Auth **Expo client plugin** (tokens in `expo-secure-store`), Google sign-in via the same Better Auth provider (configure Android/iOS OAuth clients + app scheme deep link), email OTP.

### 10D.2 Features
- Medium → level → stream/grade → subject → papers, same as web (same strings).
- Free papers: download to app storage (`expo-file-system`) + open in an in-app PDF viewer (`react-native-pdf` in a dev build) or share.
- **Library + reader** (paid): same page API; render images with watermark overlay (drawn on top, non-removable view).
- **Screen protection:** `expo-screen-capture` → `usePreventScreenCapture()` on reader screens (Android `FLAG_SECURE` blocks screenshots & recordings; iOS: content hidden during screen recording/mirroring, screenshot listener logs + shows notice). Also blank the reader when the app goes to background (app switcher preview).
- **No purchases in app:** paid items show "Available in your Library after purchase on the website" without price/buy links on iOS; follow current Play/App Store rules. Library syncs automatically.
- Offline: cache catalog JSON; paid pages are **not** stored on device (stream only) — optional encrypted cache later.
- Settings: language/medium, account, devices, sign out, delete account (store requirement).

### 10D.3 Deliverables
`mobile/README.md` (setup, `npx expo start`, EAS dev build, Google OAuth client setup for Android/iOS, store listing checklist: privacy policy URL, data safety form, account deletion), `.env.example` for mobile (`EXPO_PUBLIC_API_URL` only — no secrets in the app), basic tests for shared logic.

### 10D.4 Acceptance
Runs on an Android emulator/device via dev build: browse in all 3 languages, download a free paper, sign in (Google + OTP), see a web-purchased book in Library, read with watermark, screenshot blocked on Android, background blur works, sign out removes token. iOS build compiles (EAS) even if not tested on device.

---

## Paste-ready prompts (one phase at a time)

### 10A
```
Read CLAUDE.md and docs/10-ui-library-accounts-mobile.md §0 and Phase 10A fully.
First: confirm the asset paths in 10A.1 exist, list any conflicts with existing code/docs, and post a short plan. Wait for my "go".
Then implement 10A.1–10A.7 and run the 10A.8 checks (screenshots + Lighthouse on the production URL after deploy).
Update docs/03 and docs/09 where 10A supersedes them. Lint, typecheck, test, build must pass. Commit with explicit paths (no .env*), push to main.
```

### 10B
```
Read docs/10-ui-library-accounts-mobile.md Phase 10B and docs/audits/2026-11-30-lighthouse.md.
Do 10B.1 first and report measurements + top 5 causes (include the Atlas region). Wait for my "go".
Then apply 10B.2 and report the 10B.3 before/after table. Keep the security headers decisions in §0. Commit with explicit paths, push.
```

### 10C
```
Read CLAUDE.md and docs/10-ui-library-accounts-mobile.md §0 and Phase 10C fully, plus docs/05 and docs/06.
Post a short plan: schema changes, migrations (guest orders → users), routes added/removed, and the pdf.js page-rendering flow. Wait for my "go".
Then implement 10C.1–10C.5, update docs/05 and docs/06 to the new model, and run every 10C.6 check.
Lint, typecheck, test, build must pass. Commit with explicit paths, push.
```

### 10D
```
Read docs/10-ui-library-accounts-mobile.md §0 and Phase 10D fully.
Post a short plan: folder layout, the src/shared extraction (list files moving), /api/v1 endpoints, Expo packages + versions, auth flow. Wait for my "go".
Then implement 10D.1–10D.3 in mobile/ without breaking the web build (verify `npm run build` at root still passes and Vercel ignores mobile/). Run the 10D.4 checks you can run locally and list the ones I must do on a device.
Commit with explicit paths, push.
```

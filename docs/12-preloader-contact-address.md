# 12 — Video Preloader, Contact Email, Address

Owner request 05 Dec 2026. Keep every flow, API, SEO and security rule as is.

## 0. Facts checked
- `public/preloader.mp4`: **3.6 MB, 10.0 s, 1280×720, 24 fps, H.264 + AAC audio**. Served as-is it would add 3.6 MB to the first visit on mobile data and block the site for 10 s → not acceptable. It must be transcoded and time-capped (§1).
- Contact email `info@ank.tech` is wrong → **`info@annek.tech`**. Found in `src/content/legal.ts`, `src/app/api/contact/route.ts`, `src/lib/env.schema.ts` (default), docs, `.env.example`; also the Vercel env `NEXT_PUBLIC_CONTACT_EMAIL` (owner updates).
- Address "Ward No 6, Vankalai, Mannar" in `src/content/legal.ts` (+ footer, contact page) → owner wants **"Sri Lanka"** only.

## 1. Video preloader

### 1.1 Assets (`scripts/optimize-preloader.ts` using ffmpeg; keep the source out of `public/`)
- Move `public/preloader.mp4` → `assets-src/preloader/preloader-source.mp4` (not deployed).
- Outputs in `public/preloader/`:
  - `preloader.webm` — VP9, **no audio**, max 720×405 (16:9), ~24 fps, **first 3.0 s only** (if the brand animation needs the full clip, speed it up ×3 with `setpts=PTS/3` instead of cutting — pick whichever keeps the logo reveal; show me both durations in the summary), target **≤ 350 KB**.
  - `preloader.mp4` — H.264 baseline/main, no audio, `+faststart`, same length, target ≤ 500 KB (Safari/iOS fallback).
  - `preloader-poster.webp` — last meaningful frame (logo), ≤ 25 KB, also used as reduced-motion fallback.
- Report final sizes/durations.

### 1.2 Behaviour (`src/components/ui/Preloader.tsx` + tiny inline guard)
- Shown **once per browser session** (`sessionStorage["slb_pl"]`), on the **first full page load only** — never on client-side navigations, never inside `/admin`, `/api`, library reader, checkout/payment pages.
- Overlay: `position: fixed; inset: 0; z-index: 9999`, background `--color-paper`, video centred with `object-fit: contain`, max-width 520px on desktop, 80vw on mobile; `muted autoplay playsinline preload="auto"`, `poster` set; `aria-hidden="true"`, no focus trap; small "Skip ›" text button (bottom-right, 44px tap area).
- Hide (300 ms fade) at the **first** of: video `ended`; user taps anywhere / Skip / presses Esc; **hard cap 3.0 s** from navigation start. Also hide immediately on video `error`/`stalled` > 600 ms.
- **Skip entirely** (never render) when: `prefers-reduced-motion: reduce` → show poster for max 600 ms instead; `navigator.connection.saveData` or `effectiveType` in `2g`/`slow-2g`; JS disabled (overlay must not exist in no-JS HTML).
- No flash: an inline `<script>` in `<head>` (small, CSP allows inline today) adds `class="pl-on"` to `<html>` only when the preloader will run; the overlay is CSS-hidden unless `html.pl-on`. Page content still server-renders underneath (SEO unchanged), and `body` scroll is locked only while visible.
- Must not hurt CWV: video not preloaded on later pages; LCP element stays the page content (overlay removed before or at 3 s); CLS 0.
- Tests: unit test for the "should show" decision (session flag, reduced motion, save-data, excluded routes); Playwright: first visit shows overlay and it is gone ≤ 3.3 s; second navigation in same session shows none; `?` reduced-motion emulation shows poster only.

## 2. Contact email → `info@annek.tech`
- Single source of truth: `SITE.contactEmail` in `src/config/site.ts`, read from `NEXT_PUBLIC_CONTACT_EMAIL` with default `info@annek.tech`. `legal.ts`, footer, contact page, JSON-LD (`EducationalOrganization.email`), receipt/OTP email footers, PayHere-related pages, mobile app support link and `mobile/app.json`/README must all use it — no hard-coded addresses.
- Contact form (`/api/contact`) sends to `info@annek.tech` (reply-to = sender).
- Update `.env.example` placeholder and docs; grep must find no `info@ank.tech` anywhere.

## 3. Address → "Sri Lanka"
- `legal.ts`: `ADDRESS = "Sri Lanka"`; sentences must still read naturally (e.g. "operated by Annek, Sri Lanka").
- Footer business line: "Annek · Sri Lanka · 0701269689 · info@annek.tech". Contact page: same, no street.
- Keep the phone number.

## 4. Acceptance
Gate (lint, check:trusted, typecheck, test, build) + layout matrix pass; Lighthouse mobile on `/` (fresh session, so the preloader runs) Performance ≥ 90; production check after deploy: preloader appears once, gone ≤ 3 s, contact email and address correct on `/`, `/en/contact`, `/en/terms`, `/en/privacy`, `/en/refund-policy`.

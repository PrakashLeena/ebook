# 03 — UI / UX Design

Visual reference: **`docs/design/mockup.html`** (open in a browser). Match its look.

> **Phase 8A update:** `docs/09-ui-overhaul-and-paper-pages.md` Part A supersedes §1 visuals, §1.2 and §3
> card sizing. This file is updated to match what is built; where they disagree, 09 wins.
>
> **Phase 10A update:** `docs/10-ui-library-accounts-mobile.md` §0 and Phase 10A supersede the visual and
> content-card rules below where they conflict. The site now uses the optimized Jaffna Public Library background,
> language-aware A/L and O/L past-paper shortcuts and sitemap-indexed hubs, responsive subject/paper card grids, CSS `PaperCover`
> previews for free papers, and a branded dark footer with ANNEK attribution. Books retain their real cover images.
> The existing zero-scroll layouts and stream-selection layout remain in force.

## 1. Design direction — "Exam Paper Classic" → "Exam Paper Modern"
Feels like a clean, trustworthy exam hall paper: warm off-white paper, deep navy ink, one red "margin line" accent.
Calm, classic, zero clutter. Big tap targets. No gradients-everywhere, no glassmorphism, no carousels.
Phase 8A keeps that identity and adds depth (soft card shadows) and light, CSS-only motion.

### 1.1 Tokens (Tailwind v4 `@theme` in `globals.css`)
```css
@theme {
  --color-paper:   #FAF7F0;   /* page background */
  --color-card:    #FFFFFF;
  --color-ink:     #1B2A4A;   /* primary text, primary buttons */
  --color-ink-2:   #4A5875;   /* secondary text */
  --color-line:    #E4DED0;   /* borders, dividers */
  --color-margin:  #C8372D;   /* red margin-line accent, used sparingly */
  --color-free:    #1F7A4D;   /* "Free" badge */
  --color-paid:    #B7791F;   /* "Paid" / price badge */
  --color-focus:   #2F6FED;
  /* level tints (card left border + icon bg) */
  --color-al:      #1B2A4A;
  --color-ol:      #2F6B5E;
  --color-grade:   #8A4B2A;
  --radius-card: 14px;
  --font-sans: "Noto Sans", "Noto Sans Sinhala", "Noto Sans Tamil", system-ui, sans-serif;
  /* Phase 8A depth */
  --shadow-card:       0 1px 2px rgb(27 42 74 / .06), 0 4px 16px rgb(27 42 74 / .06);
  --shadow-card-hover: 0 2px 4px rgb(27 42 74 / .08), 0 10px 28px rgb(27 42 74 / .12);
}
```
- Fonts: Latin `Noto_Sans` via `next/font/google`; Tamil / Sinhala self-hosted at fixed versioned URLs
  (`public/fonts/noto-sans-{tamil,sinhala}-v1.woff2`, `@font-face` in `globals.css`, `display: swap`, immutable cache).
  Each `/ta*` or `/si*` document gets an HTTP `Link` preload for only its script font (`next.config.mjs`) — not
  `ReactDOM.preload()` / a JSX `<link>`, which ride along in prefetched RSC payloads and pull the other script's font.
  The stack is `script font → Noto Sans → system`, with no literal family fallbacks, so a "සි"/"த" in the language
  switch never downloads the other script, and joiners in Sinhala text don't pull Noto Sans's Devanagari subset.
- Tamil/Sinhala glyphs are tall → line-height **1.5** min; Tamil labels are long → allow 2 lines on cards, never truncate subject names.
- Base font 16px; card titles 20–22px; contrast ≥ 4.5:1.
- Touch targets ≥ 48px high. Spacing scale 4/8/12/16/24.
- Motion is CSS only (no Framer Motion, no JS animation library). Component classes live in `globals.css` `@layer components`:
  - `.card`: white, `rounded-2xl`, 1px `--color-line` border, `--shadow-card`. `.card-lift`: on hover (only under
    `@media (hover:hover)`) `translateY(-3px)` + `--shadow-card-hover` + border tint. `.card-press` / `:active`: `scale(.98)`.
    All 180 ms ease-out. `.row-lift` is the same for list rows, with a 1px lift.
  - `.enter`: fade + slide up 8px on first paint via `@starting-style`, staggered with `--i` (`calc(var(--i) * 40ms)`).
    Cards that hold the LCP image add `.enter-slide` (slide only, no fade — a fade would delay LCP).
  - `.btn-primary`: navy with a subtle inner highlight. Free download buttons show icon + size → spinner → ✓ for 1.5 s.
  - Equal segmented tabs (term tabs, package mode) use `<SlidingIndicator>`: one pill moved with a CSS transform.
    Category tabs are links, so their active pill carries `view-transition-name` and slides between pages through
    React `<ViewTransition>` (around page content in `PageShell` / `ZeroScrollShell`; 160 ms cross-fade).
  - Sticky year headers: `bg-paper/75 backdrop-blur-md`; header: `bg-paper/85 backdrop-blur-md`.
  - Shimmer skeletons (`.skeleton`, `<PageSkeleton>`) in the `loading.tsx` of content routes (never on the 4 primary screens).
  - `prefers-reduced-motion: reduce` → no transforms, no entrance, no shimmer, no view-transition animation.

### 1.2 Signature element
A faint **red vertical margin line** on the page background at left (desktop only, `lg:`), the red hyphen in the
**e-book** wordmark, and the ruled-paper **hero strip** (CSS gradients, zero image bytes) on `/` and `/[lang]`.
Level tints colour icon tiles and grade numerals; the old 4px left card border is gone (Phase 8A).

## 2. Layout shell
```
┌──────────────────────────────┐
│ [←]  e-book        [த|EN|සි] │ header 56px (sticky). Back hidden on "/"
│ Home › A/L › Bio/Maths       │ breadcrumbs 28px (hidden on "/" and "/[lang]")
├──────────────────────────────┤
│                              │
│        content               │
│                              │
└──────────────────────────────┘
```
- Language switch = 3 always-visible segmented buttons (no dropdown). Switching keeps the same path (`/ta/al/tech` → `/si/al/tech`).
- Back button uses the **parent route** (not `history.back()`), so it works from shared links.

## 3. Zero-scroll primary screens (Phase 8A: proportional, centred cards)
`<ZeroScrollShell>` = header (+ crumbs) (+ hero) + `<main class="zs-main">` + `<MiniFooter>`, exactly `100dvh`.
`<main>` centres the card group vertically and horizontally. **Cards keep natural, proportional sizes**; they are no
longer stretched to fill the screen, and the empty space around them is intentional.
`<ChoiceGrid layout="cards|rows|tiles">` picks the layout:

| Layout | Phones (< 640px) | ≥ `sm` |
|---|---|---|
| `cards` (`/`, `/[lang]`) | one column, max-width 440px, gap 10px | 3 in a row, max-width 1040px |
| `rows` (`/[lang]/al`) | compact rows: 48px icon tile + name + 1-line subject preview, max-width 520px | 3 + 2 centred medium cards |
| `tiles` (`/[lang]/grade`) | 2-col square-ish tiles (max 160px, height `min(160px, 21dvh)`), "10" centred on the last row | one row of 5 |

**Level cards** (`<LevelCard>`, `/[lang]`): decorative photo + localized HTML title (the real heading) + 1-line hint.
- Phones: image on top, 16:9, `height: min(22dvh, width × 9/16)`; the image shrinks first.
- Phones 601–700px tall (e.g. 360×640): the image becomes a left thumbnail (34% width) beside the text, because a
  16:9 strip would shrink to a ~30px sliver there.
- ≥ `sm`: card aspect ≈ 4/5 (capped at `100dvh − 268px`), image on top at 16:10.
- `max-height: 600px`: images hidden → text-only cards. `max-height: 520px`: the shell falls back to normal scrolling.

**Medium cards** (`<MediumCard>`, `/`): large native glyph (அ / A / අ) in a tinted circle + native name + "Tamil Medium".
Typographic, no photos. **Streams / grades**: `lucide-react` icons or numerals in tinted tiles; no photos.

**Hero strip** (`<Hero>`) on `/` and `/[lang]`: wordmark + one-line tagline (`heroTagline`) on a CSS ruled-paper
pattern. The header leaves out its wordmark on those screens; `/` has no header (it had no back / language switch).

**Footer** on these screens (`<MiniFooter>`): one 24px link row (Contact · Terms · Privacy) + the not-affiliated line.
Full footer only on content pages.

Zero-scroll is still required on 360×640 for `/`, `/[lang]`, `/[lang]/al`, `/[lang]/grade` (scrollHeight ≤ innerHeight).

| Route | Cards | Each card shows |
|---|---|---|
| `/` | தமிழ் · English · සිංහල | Glyph circle, big native script name, small line "Tamil Medium" etc. **This page shows all 3 scripts** |
| `/[lang]` | A/L · O/L · Grades 6–10 | Level photo + name in UI lang + 1-line hint ("Past papers, model papers, books") |
| `/[lang]/al` | Bio/Maths · Technology · Commerce · Arts · Common | Name + subject preview (1 line on phones, 2 on ≥ sm, ellipsis allowed) |
| `/[lang]/grade` | 6 · 7 · 8 · 9 · 10 | Big numeral + "Grade"/"ශ්‍රේණිය"/"தரம்" |

Also on `/[lang]`: a slim row "📚 Books & Notes (Store)" under the cards — a row, not a card, so the 3 cards stay dominant.

### 3.1 Level images (docs/09 §A3)
- `npm run images:optimize` (`scripts/optimize-images.ts`, sharp) crops the source photos to 16:9 anchored top-left
  (keeps the emblem/heading side) and writes AVIF + WebP at 800w and 400w, **never upscaled** (A/L 699w, O/L 547w max)
  to `public/images/levels/{al,ol,grade}-{width}.{avif,webp}`, plus the manifest `src/config/levelImages.generated.ts`.
  Originals stay outside git (re-run with `--src <dir>`).
- `<LevelPicture>` renders them with next/image `getImageProps` + `unoptimized` (static files, no Image Optimization
  quota): `<picture>` with an AVIF source and a WebP `<img>`, `sizes="(max-width:640px) 92vw, 340px"`,
  `object-position: left center`. Only the first card is eager with `fetchPriority="high"`; the others are lazy.
- The photos have English text baked in; they are decorative (`alt=""`, `aria-hidden`) and the code never relies on it.
- ⚠️ The photos show the **Sri Lanka national emblem**. Every footer carries, in ta/en/si (`notAffiliated`):
  *"e-book is an independent platform and is not affiliated with the Department of Examinations, Sri Lanka."*
  Emblem-free images are the safer choice before launch.

## 4. Content screens (scroll allowed)

### 4.1 Stream page `/[lang]/al/[stream]`
1. Title "Bio / Maths — Subjects".
2. **Subject list**: full-width rows (icon · name · paper count · chevron). Shared subjects show a small "Shared" badge? → **No**, keep clean; not needed for users.
3. **Package Builder** card (below subjects):
   - Preset chips (always visible): `Maths Trio` `Bio Trio` `Custom`.
   - Subject checkboxes (large, 2-col) — preset pre-ticks them.
   - Mode segmented control: `Single Year` | `Year Range`.
   - Year selects: native `<select>` (native = best mobile UX; this is not an accordion).
   - Summary line: "3 subjects · 2020–2023 · ~42 files · ~180 MB".
   - Turnstile widget (managed/invisible) + primary button **Download ZIP**.
   - States: preparing (spinner + "Preparing your package… this can take up to a minute the first time"), ready (auto-starts download), error.

### 4.2 Subject page `/[lang]/al/[stream]/[subject]/[[category]]`
```
Physics                                  (h1)
[Past Papers] [Model Papers] [FWC] [Elaboration Books]   ← tab bar: horizontally scrollable pills, ALL visible (no "more" menu)
──────────────────────────────────────────
Download a range:  From [2015▾]  To [2024▾]  [⬇ ZIP]     ← only when category.supportsYearRange
──────────────────────────────────────────
2024                                     ← year group header (sticky)
  📄 Part I            2.1 MB   [⬇]
  📄 Part II           3.4 MB   [⬇]
  📄 Marking Scheme    1.2 MB   [⬇]
2023
  ...
```
- Tabs are **links** (`/ta/al/bio-maths/physics/model-papers`) → each tab is its own indexable URL. Active tab via path.
- Rows group by year (desc), then part order (Part I, II, III, Marking Scheme).
- Paid row: price badge `Rs. 350` + **Buy** button — always (there are no public accounts, so pages never know who owns what and stay fully ISR-cacheable). Buyers download from their emailed link.
- Books tab (elaboration/short notes): card grid with cover, title, pages, price.
- Empty state: friendly line + "Check back soon" + link to other tabs.

### 4.3 O/L
`/[lang]/ol` = subject list (rows, grouped "Core subjects" / "Basket subjects") + Package Builder (preset "O/L Core").
`/[lang]/ol/[subject]/[[category]]` = same as 4.2. Grade 11 term papers appear here under the "Term Test Papers" tab using the grade-style filters (4.4).

### 4.4 Grade subject page `/[lang]/grade/[grade]/[subject]`
```
Grade 7 · Mathematics
[Term 1] [Term 2] [Term 3]                      ← 3 equal segmented tabs, always visible
(All) (Northern) (Western) (Royal) (Visakha) (Model)   ← filter chips, horizontal scroll, instant (client filter)
──────────
📄 Western Province – 2024        [⬇]
📄 Royal College – 2024           [⬇]
```
- Term + chip state in search params (`?term=2&source=western-province`) → shareable; page canonical = base URL.
- Filtering is client-side over the already-loaded list (lists are small) → instant.

### 4.5 Store `/[lang]/books`, `/[lang]/books/[slug]`
- Filter row: Level chips (A/L · O/L · Grades) + Subject select.
- Book detail: cover, title, description, pages, medium, price, **Buy with PayHere** button, "What you get" bullets (watermarked PDF, 5 downloads, download link emailed — no account needed), refund note link.

> **Phase 10A card/preview override:** Subject and past-paper lists, including the A/L and O/L past-paper hubs,
> use the responsive full-width grid in 10A.5. Free past papers use the text-based `PaperCover` described in 10A.6
> instead of page-one thumbnail images; paid books continue to use their real covers. The future student-account
> and protected-reader changes are specified in Phase 10C and are not part of this phase.

### 4.6 Checkout, return, download (no public login)
- **Public users never log in.** No login, account or "My purchases" pages, no login links anywhere on public pages.
- `/[lang]/checkout/[resourceId]`: guest form — **first name, last name, email, mobile** (big inputs, autocomplete) + hint "No account needed. We email your download link" + Turnstile + "Pay Rs. X with PayHere". Submits a server-generated form.
- `/[lang]/payment/return?order_id=`: only the browser that checked out (HttpOnly cookie) sees the status. Polls `/api/orders/[orderId]/status` every 2s (max 60s) → "Payment successful ✓ [Download]" shown **once** + "this button is shown only once — the same link is in your email"; afterwards / on other devices: "Your download link has been emailed to you" + **Get a new link**.
- `/[lang]/download/[orderId]?t=…` (emailed link): title, order number, **[Download]** (form POST), "N downloads left", **Get a new link**. Bad / revoked link → 403 page with "Get a new link".
- `/[lang]/resend-link`: email + order number (EB-…) + Turnstile → always "If these details match a paid order, we have emailed a new link."

### 4.7 Admin login (`/admin/login`, English)
Two big buttons: **Continue with Google**, **Email me a code** (OTP). Turnstile on submit. No passwords. Only `ADMIN_EMAILS` can sign in; the "code sent" text is deliberately non-committal ("If {email} is an admin address…").

## 5. Components checklist
`Header, Hero (Wordmark), LangSwitch, BackButton, Breadcrumbs, ZeroScrollShell, ChoiceGrid, LevelCard, MediumCard,
StreamCard, GradeTile, LevelPicture, SubjectRow, CategoryTabs, YearGroup, ResourceRow, DownloadButton, BuyButton,
PriceBadge, YearRangeDownload, PackageBuilder, PresetChips, TermTabs, SlidingIndicator, FilterChips, BookCard,
Turnstile, EmptyState, Toast, Spinner, PageSkeleton, Footer / MiniFooter`.

## 6. Accessibility & performance budget
- Lighthouse mobile (simulated 4G) on primary screens: Performance ≥ 90, LCP ≤ 2.0 s, CLS ≤ 0.05 (docs/09 §A4),
  100 Accessibility, 100 SEO; images above the fold ≤ 150 KB total.
- JS on primary screens < 150 KB gz (App Router runtime ≈ 115 KB is the floor). The screens themselves are pure Server Components — no app client components on them.
- All interactive elements keyboard reachable, visible focus ring (`--color-focus`), `aria-current="page"` on active tab, `lang` attribute on `<html>` per route (`ta-LK`, `en-LK`, `si-LK`).
- Images: `next/image`, covers ≤ 40 KB WebP; level images per §3.1 (≤ 60 KB each). Paper thumbnails (Phase 8B) are
  pre-generated WebP in R2 rendered `unoptimized`, never routed through Vercel Image Optimization.

## 7. Admin UI
English-only, desktop-first but usable on mobile. Plain tables + forms. See `07-admin.md`.

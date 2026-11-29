# 03 — UI / UX Design

Visual reference: **`docs/design/mockup.html`** (open in a browser). Match its look.

## 1. Design direction — "Exam Paper Classic"
Feels like a clean, trustworthy exam hall paper: warm off-white paper, deep navy ink, one red "margin line" accent.
Calm, classic, zero clutter. Big tap targets. No gradients-everywhere, no glassmorphism, no carousels.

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
}
```
- Fonts via `next/font/google`: `Noto_Sans`, `Noto_Sans_Sinhala`, `Noto_Sans_Tamil` (subset, `display: swap`). Load only the script needed for the current `[lang]` + Latin.
- Tamil/Sinhala glyphs are tall → line-height **1.5** min; Tamil labels are long → allow 2 lines on cards, never truncate subject names.
- Base font 16px; card titles 20–22px; contrast ≥ 4.5:1.
- Touch targets ≥ 48px high. Spacing scale 4/8/12/16/24.
- Motion: only 150ms press/hover feedback (`active:scale-[0.98]`). Respect `prefers-reduced-motion`.

### 1.2 Signature element
Every card has a **4px left border in the level tint** and a faint **red vertical margin line** on the page background at left (desktop only, `lg:`). This is the brand.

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

## 3. Zero-scroll primary screens
Implement once as `<ChoiceGrid>`:
```tsx
<main className="h-[calc(100dvh-56px-28px)] grid gap-3 p-3" style={{gridTemplateRows:`repeat(${n},1fr)`}}>
```
- Cards stretch to fill; content centred; min card height 72px.
- Fallback: `@media (max-height: 560px)` → switch to normal flow (scroll allowed) so nothing is clipped on tiny/landscape screens.
- On ≥ `sm`: 3 cards in a row (`grid-cols-3`), max-width 960px, centred.
- Footer links (Contact · Terms · Privacy) on these screens: a single 24px text row inside the viewport; full footer only on content pages.

| Route | Cards | Each card shows |
|---|---|---|
| `/` | தமிழ் · English · සිංහල | Big native script name, small line "Tamil Medium" etc. **This page shows all 3 scripts** |
| `/[lang]` | A/L · O/L · Grades 6–10 | Name in UI lang + 1-line hint ("Past papers, model papers, books") |
| `/[lang]/al` | Bio/Maths · Technology · Commerce · Arts · Common | Name + subject chips preview ("Physics · Chemistry · Biology…") one line, ellipsis allowed here |
| `/[lang]/grade` | 6 · 7 · 8 · 9 · 10 | 2-column grid: 6|7, 8|9, 10 full width. Huge numeral + "Grade"/"ශ්‍රේණිය"/"தரம்" |

Also add on `/[lang]`: a slim 4th row link "📚 Books & Notes (Store)" — row, not a card, so the 3 cards stay dominant.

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

### 4.6 Checkout, return, download (no public login)
- **Public users never log in.** No login, account or "My purchases" pages, no login links anywhere on public pages.
- `/[lang]/checkout/[resourceId]`: guest form — **first name, last name, email, mobile** (big inputs, autocomplete) + hint "No account needed. We email your download link" + Turnstile + "Pay Rs. X with PayHere". Submits a server-generated form.
- `/[lang]/payment/return?order_id=`: only the browser that checked out (HttpOnly cookie) sees the status. Polls `/api/orders/[orderId]/status` every 2s (max 60s) → "Payment successful ✓ [Download]" shown **once** + "this button is shown only once — the same link is in your email"; afterwards / on other devices: "Your download link has been emailed to you" + **Get a new link**.
- `/[lang]/download/[orderId]?t=…` (emailed link): title, order number, **[Download]** (form POST), "N downloads left", **Get a new link**. Bad / revoked link → 403 page with "Get a new link".
- `/[lang]/resend-link`: email + order number (EB-…) + Turnstile → always "If these details match a paid order, we have emailed a new link."

### 4.7 Admin login (`/admin/login`, English)
Two big buttons: **Continue with Google**, **Email me a code** (OTP). Turnstile on submit. No passwords. Only `ADMIN_EMAILS` can sign in; the "code sent" text is deliberately non-committal ("If {email} is an admin address…").

## 5. Components checklist
`Header, LangSwitch, BackButton, Breadcrumbs, ChoiceGrid, ChoiceCard, SubjectRow, CategoryTabs, YearGroup,
ResourceRow, DownloadButton, BuyButton, PriceBadge, YearRangeDownload, PackageBuilder, PresetChips, TermTabs,
FilterChips, BookCard, Turnstile, EmptyState, Toast, Spinner, Footer`.

## 6. Accessibility & performance budget
- Lighthouse mobile ≥ 95 Performance / 100 Accessibility / 100 SEO on primary screens.
- JS on primary screens < 150 KB gz (App Router runtime ≈ 115 KB is the floor). The screens themselves are pure Server Components — no app client components on them.
- All interactive elements keyboard reachable, visible focus ring (`--color-focus`), `aria-current="page"` on active tab, `lang` attribute on `<html>` per route (`ta-LK`, `en-LK`, `si-LK`).
- Images: `next/image`, covers ≤ 40 KB WebP.

## 7. Admin UI
English-only, desktop-first but usable on mobile. Plain tables + forms. See `07-admin.md`.

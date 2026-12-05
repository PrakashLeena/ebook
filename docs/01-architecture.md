# 01 — Architecture

## 1. Stack (pin latest stable at scaffold time)
| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router, latest stable)** + React + TypeScript | One deployable folder, RSC, ISR |
| Styling | **Tailwind CSS v4** (CSS-first config in `globals.css`) | Small CSS, mobile-first |
| DB | **MongoDB Atlas** + **Mongoose** | As requested |
| Auth | **Better Auth** (MongoDB adapter, Google OAuth + email OTP) — **admins only** (`ADMIN_EMAILS`) | Maintained, cookie sessions, works with App Router. Public users never log in; buyers use guest checkout + emailed download links. |
| Files | **Cloudflare R2** via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | S3-compatible, zero egress |
| ZIP | `archiver` (stream) + `@aws-sdk/lib-storage` (multipart upload) | Build ZIP once, cache in R2 |
| PDF watermark | `pdf-lib` | Pure JS, works in Node runtime |
| Validation | **Zod** | Every input |
| Rate limiting | **MongoDB fixed window** (`ratelimits` collection, TTL index, atomic `$inc` upsert) | Serverless needs a shared store; Mongo is already there — no extra service |
| Bot check | **Cloudflare Turnstile** | Admin login, checkout, resend-link, contact, bulk ZIP |
| Payments | **PayHere Checkout API** (form POST) | Sri Lanka |
| Email | **Resend** (admin OTP + buyer download links) | Required in production |
| Hosting | **Vercel** (Node runtime for API routes) + Cloudflare in front of R2 custom domain | |
| Tests | Vitest | |

> **Next.js 16+ note:** `middleware.ts` is renamed to `proxy.ts`. Use whichever file the installed version expects. This doc says "proxy" for both.

## 2. Key decisions & corrections to the original brief
1. **Two R2 buckets, not one.**
   - `ebook-public` → free past papers. Served through a Cloudflare **custom domain** (`files.<domain>`) with long cache headers → fastest possible downloads, CDN cached.
   - `ebook-private` → paid books/papers, watermarked copies, ZIP bundles. **No public access, ever.** Presigned GET only.
   - Free downloads still go through `/api/download/[id]` (counts + rate limit) which 302-redirects to the CDN URL.
2. **ZIPs are built once and cached.** A package = sorted list of resource IDs → SHA-256 → `bundles/<hash>.zip` in the private bucket. Second request for the same package = instant presigned URL. This avoids Vercel response-size/time limits and saves CPU. (Details: `04-downloads.md`.)
3. **Paid items are never inside free ZIP packages.** Package/range downloads include only free resources; paid ones are listed with a "Buy" button.
4. **No public accounts.** Only admins log in (`/admin/login`, `ADMIN_EMAILS` allow-list). Paid items use **guest checkout** (name, email, mobile); access is per **order**, proven by a 256-bit token in an emailed link (`/[lang]/download/[orderId]?t=…`, only its sha256 stored). The PayHere return page shows the link once, only to the browser holding that order's short-lived HttpOnly `SameSite=Lax` checkout cookie. Cookies stay `Lax` (not `Strict`) so they survive the cross-site redirect back from PayHere / Google.
5. **"Uncrackable" is not technically possible** for a file someone can view. We make piracy *costly and traceable*: private bucket, 60–120 s URLs, per-buyer watermark (buyer email + order ID on every page), download caps per purchase, rate limits, audit log.
6. **Shared subjects canonicalise to one URL for SEO.** ICT lives at many stream URLs; each subject has a `primaryStream` and all copies set `<link rel="canonical">` to it.
7. **Grade 11 = O/L year.** Grade 11 term papers (present in keyword list) go under O/L → category "Term Test Papers" (with term + source filters, same UI as grades).
8. **Common subjects include GIT** (General Information Technology) alongside General English and CGT.
9. **Subjects have `mediums[]`.** e.g. "Tamil" (as a subject) is not offered in Sinhala medium; Arts lists differ per medium.
10. **PayHere needs public policy pages** (Terms, Privacy, Refund, Contact with address/phone) for merchant approval → included in routes.
11. **Notify URL cannot be localhost.** Use `cloudflared tunnel` / ngrok + PayHere **sandbox** during development.

## 3. Folder structure
```
website/
├─ CLAUDE.md
├─ docs/                         # these specs
├─ public/
│  ├─ icons/  og/  favicon.ico
├─ scripts/
│  ├─ seed.ts                    # dictionary, subjects, categories, sources, presets
│  └─ make-admin.ts              # promote a user email to ADMIN
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx              # root: fonts, <html lang> set per segment
│  │  ├─ page.tsx                # "/" medium selector (zero-scroll)
│  │  ├─ sitemap.ts  robots.ts  manifest.ts
│  │  ├─ [lang]/
│  │  │  ├─ layout.tsx           # validates lang ∈ {ta,en,si}, header, breadcrumbs
│  │  │  ├─ page.tsx             # level selector (zero-scroll)
│  │  │  ├─ al/
│  │  │  │  ├─ page.tsx          # 5 stream cards (zero-scroll)
│  │  │  │  ├─ [stream]/page.tsx             # subjects in stream + package builder
│  │  │  │  └─ [stream]/[subject]/[[...category]]/page.tsx  # tabs + papers
│  │  │  ├─ ol/
│  │  │  │  ├─ page.tsx          # O/L subjects + package builder
│  │  │  │  └─ [subject]/[[...category]]/page.tsx
│  │  │  ├─ grade/
│  │  │  │  ├─ page.tsx          # Grade 6–10 grid (zero-scroll)
│  │  │  │  ├─ [grade]/page.tsx  # subjects
│  │  │  │  └─ [grade]/[subject]/page.tsx    # Term tabs + filter chips
│  │  │  ├─ books/page.tsx  books/[slug]/page.tsx   # paid store
│  │  │  ├─ checkout/[resourceId]/page.tsx   # guest checkout (no login)
│  │  │  ├─ payment/return/page.tsx  payment/cancel/page.tsx   # cookie-bound
│  │  │  ├─ download/[orderId]/page.tsx      # emailed link ?t=<token>
│  │  │  ├─ resend-link/page.tsx             # lost link → new link by email
│  │  │  ├─ forbidden.tsx                    # 403 (bad / revoked link)
│  │  │  ├─ contact/page.tsx  terms/  privacy/  refund-policy/
│  │  ├─ admin/                  # English-only UI, noindex, requireAdmin()
│  │  │  ├─ login/page.tsx        # the ONLY login (ADMIN_EMAILS)
│  │  │  ├─ layout.tsx  page.tsx (dashboard)
│  │  │  ├─ resources/  (list, new, [id])
│  │  │  ├─ bulk-upload/
│  │  │  ├─ subjects/  categories/  sources/  presets/
│  │  │  ├─ dictionary/  orders/  users/  audit/
│  │  └─ api/
│  │     ├─ auth/[...all]/route.ts
│  │     ├─ download/[id]/route.ts          # GET free → 302 CDN (paid → 403)
│  │     ├─ orders/[orderId]/download/route.ts  # POST token → entitlement → watermark → presign → 303
│  │     ├─ orders/[orderId]/status/route.ts    # GET (checkout cookie) → status + one-time link
│  │     ├─ resend-link/route.ts            # POST → rotate token + email (generic answer)
│  │     ├─ package/route.ts                # POST → Turnstile → build/cached ZIP
│  │     ├─ checkout/route.ts               # POST guest → order + cookie + hash
│  │     ├─ payhere/notify/route.ts         # POST from PayHere (no auth, md5sig)
│  │     ├─ contact/route.ts
│  │     └─ admin/
│  │        ├─ upload-url/route.ts          # presigned PUT
│  │        ├─ resources/route.ts  resources/[id]/route.ts
│  │        └─ ... (subjects, categories, sources, presets, dictionary)
│  ├─ components/
│  │  ├─ nav/  (ChoiceCard, ChoiceGrid, Breadcrumbs, BackButton, Header, LangSwitch)
│  │  ├─ resources/ (Tabs, ResourceList, ResourceRow, YearRangeDownload, FilterChips, TermTabs)
│  │  ├─ package/ (PackageBuilder, PresetChips)
│  │  ├─ store/ (BookCard, BuyButton, PriceTag)
│  │  ├─ admin/ (ResourceForm, LabelPreview, UploadDropzone, DataTable)
│  │  └─ ui/ (Button, Badge, Spinner, Turnstile, Toast)
│  ├─ config/
│  │  ├─ site.ts                 # name, email, social, defaults
│  │  └─ seo.ts                  # keywords + generators (see 08-seo.md)
│  ├─ lib/
│  │  ├─ db/ (connect.ts, models/*.ts, queries/*.ts)
│  │  ├─ auth/ (auth.ts, admin-gate.ts, session.ts → requireAdmin)
│  │  ├─ payments/ (orders.ts, tokens.ts, access.ts, checkout-cookie.ts, receipt.ts, expiry.ts)
│  │  ├─ i18n/ (ui.ts strings, dictionary.ts, labels.ts, locales.ts)
│  │  ├─ r2/ (client.ts, presign.ts, keys.ts)
│  │  ├─ zip/ (buildPackage.ts)
│  │  ├─ payhere/ (hash.ts, verify.ts, config.ts)
│  │  ├─ pdf/ (watermark.ts)
│  │  ├─ security/ (ratelimit.ts [MongoDB], turnstile.ts, origin.ts, audit.ts)
│  │  └─ validation/ (*.schema.ts)
│  └─ proxy.ts (or middleware.ts)
├─ tests/  (payhere, labels, download-access, admin-login, security, …)
├─ next.config.mjs
├─ .env.example
└─ package.json
```

## 4. `.env.example`
```bash
# ── Site
NEXT_PUBLIC_SITE_URL=https://example.lk
NEXT_PUBLIC_CONTACT_EMAIL=info@annek.tech

# ── MongoDB
MONGODB_URI=mongodb+srv://USER:PASS@cluster.mongodb.net/ebook?retryWrites=true&w=majority

# ── Auth (Better Auth)
AUTH_SECRET=                      # openssl rand -base64 32
AUTH_URL=https://example.lk
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
RESEND_API_KEY=                   # admin OTP + buyer download-link emails
EMAIL_FROM="e-book <no-reply@example.lk>"
ADMIN_EMAILS=info@annek.tech        # comma list — the ONLY emails that can log in (created as ADMIN)

# ── Cloudflare R2
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_PUBLIC_BUCKET=ebook-public
R2_PRIVATE_BUCKET=ebook-private
NEXT_PUBLIC_R2_PUBLIC_BASE_URL=https://files.example.lk   # custom domain bound to public bucket
R2_PRESIGN_GET_TTL=90             # seconds (60–120)
R2_PRESIGN_PUT_TTL=600

# ── Cloudflare Turnstile
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=

# ── PayHere
PAYHERE_MODE=sandbox              # sandbox | live
PAYHERE_MERCHANT_ID=
PAYHERE_MERCHANT_SECRET=          # domain-specific secret from PayHere dashboard
PAYHERE_CURRENCY=LKR

# ── Vercel cron
CRON_SECRET=                      # openssl rand -base64 32

# Rate limiting uses the MongoDB `ratelimits` collection (TTL index) — no extra service.
```

**Required in production** (startup fails fast without them — `PRODUCTION_REQUIRED` in `src/lib/env.ts`):
`NEXT_PUBLIC_SITE_URL`, `MONGODB_URI`, `AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAILS`,
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`NEXT_PUBLIC_R2_PUBLIC_BASE_URL`, `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `CRON_SECRET`.
Optional: `AUTH_URL` (defaults to the site URL), `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (admin Google sign-in), `NEXT_PUBLIC_CONTACT_EMAIL`, `PAYHERE_MODE` (set `live`), bucket names / TTLs (defaults).

## 5. Rendering & caching strategy
| Route type | Strategy |
|---|---|
| `/`, `/[lang]`, `/[lang]/al`, stream/subject/grade pages | Static + **ISR** (`revalidate = 3600`) + `generateStaticParams` for langs/streams/grades/subjects |
| Resource lists | Server Component query, cached with `unstable_cache`/`"use cache"` tag `resources:<subjectId>`; admin publish calls `revalidateTag` |
| `/checkout`, `/payment/*`, `/download/*`, `/resend-link`, `/admin/*` | Dynamic, no cache |
| `/api/download/*`, `/api/package` | Dynamic, `Cache-Control: no-store` |
| Free PDFs on CDN | `Cache-Control: public, max-age=31536000, immutable` (keys include a content hash so updates get new keys) |

## 6. Request flows (summary)
```
Free download:   tap → /api/download/:id → ratelimit → resource.isPaid=false → 302 → files.<domain>/<key>
Paid download:   emailed link /:lang/download/:orderId?t= → token ok (sha256, constant-time) + PAID + not revoked → [Download] POST /api/orders/:orderId/download → cap → (watermarked copy exists? else build) → presign 90s → 303
Package ZIP:     select → POST /api/package {ids|range} + Turnstile → only free ids → hash → cached? presign : build → presign
Purchase:        Buy → /checkout/:id (guest: name, email, mobile + Turnstile) → POST /api/checkout → Order PENDING + checkout cookie + hash → auto-submit form to PayHere
                 PayHere → POST /api/payhere/notify → verify md5sig+merchant+amount+currency → Order PAID + token hash + Entitlement(orderId) → email link
                 PayHere → redirect /payment/return?order_id → (checkout cookie only) polls status → shows the link ONCE
```

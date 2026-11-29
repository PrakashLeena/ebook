# 01 — Architecture

## 1. Stack (pin latest stable at scaffold time)
| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router, latest stable)** + React + TypeScript | One deployable folder, RSC, ISR |
| Styling | **Tailwind CSS v4** (CSS-first config in `globals.css`) | Small CSS, mobile-first |
| DB | **MongoDB Atlas** + **Mongoose** | As requested |
| Auth | **Better Auth** (MongoDB adapter, Google OAuth + email OTP, admin/role plugin) | Maintained, cookie sessions, works with App Router. (Auth.js is fine too if preferred — keep the same `requireUser()/requireAdmin()` API.) |
| Files | **Cloudflare R2** via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | S3-compatible, zero egress |
| ZIP | `archiver` (stream) + `@aws-sdk/lib-storage` (multipart upload) | Build ZIP once, cache in R2 |
| PDF watermark | `pdf-lib` | Pure JS, works in Node runtime |
| Validation | **Zod** | Every input |
| Rate limiting | **Upstash Redis** + `@upstash/ratelimit` | Serverless needs a shared store (in-memory limits don't work across instances) |
| Bot check | **Cloudflare Turnstile** | Login, checkout, contact, bulk ZIP |
| Payments | **PayHere Checkout API** (form POST) | Sri Lanka |
| Email | Resend (OTP + receipts) — optional | |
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
4. **Session cookie `SameSite=Lax`, not `Strict`.** With Strict, users returning from PayHere (cross-site redirect) or opening a link from WhatsApp appear logged out. Lax + `HttpOnly` + `Secure` + Origin-check on POST is the correct, safe setting. Admin cookie may use a separate short session.
5. **"Uncrackable" is not technically possible** for a file someone can view. We make piracy *costly and traceable*: private bucket, 60–120 s URLs, per-user watermark (email + order ID on every page), download caps per purchase, rate limits, audit log.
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
│  │  │  ├─ account/page.tsx     # my purchases (auth)
│  │  │  ├─ login/page.tsx
│  │  │  ├─ checkout/[resourceId]/page.tsx
│  │  │  ├─ payment/return/page.tsx  payment/cancel/page.tsx
│  │  │  ├─ contact/page.tsx  terms/  privacy/  refund-policy/
│  │  ├─ admin/                  # English-only UI, noindex, requireAdmin()
│  │  │  ├─ layout.tsx  page.tsx (dashboard)
│  │  │  ├─ resources/  (list, new, [id])
│  │  │  ├─ bulk-upload/
│  │  │  ├─ subjects/  categories/  sources/  presets/
│  │  │  ├─ dictionary/  orders/  users/  audit/
│  │  └─ api/
│  │     ├─ auth/[...all]/route.ts
│  │     ├─ download/[id]/route.ts          # GET → entitlement → presign → 302
│  │     ├─ package/route.ts                # POST → Turnstile → build/cached ZIP
│  │     ├─ checkout/route.ts               # POST → create order + hash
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
│  │  ├─ auth/ (auth.ts, session.ts → requireUser, requireAdmin)
│  │  ├─ i18n/ (ui.ts strings, dictionary.ts, labels.ts, locales.ts)
│  │  ├─ r2/ (client.ts, presign.ts, keys.ts)
│  │  ├─ zip/ (buildPackage.ts)
│  │  ├─ payhere/ (hash.ts, verify.ts, config.ts)
│  │  ├─ pdf/ (watermark.ts)
│  │  ├─ security/ (ratelimit.ts, turnstile.ts, origin.ts, audit.ts)
│  │  └─ validation/ (*.schema.ts)
│  └─ proxy.ts (or middleware.ts)
├─ tests/  (payhere.test.ts, labels.test.ts, entitlement.test.ts)
├─ next.config.mjs
├─ .env.example
└─ package.json
```

## 4. `.env.example`
```bash
# ── Site
NEXT_PUBLIC_SITE_URL=https://example.lk
NEXT_PUBLIC_CONTACT_EMAIL=info@ank.tech

# ── MongoDB
MONGODB_URI=mongodb+srv://USER:PASS@cluster.mongodb.net/ebook?retryWrites=true&w=majority

# ── Auth (Better Auth)
AUTH_SECRET=                      # openssl rand -base64 32
AUTH_URL=https://example.lk
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
RESEND_API_KEY=                   # for email OTP + receipts
EMAIL_FROM="e-book <no-reply@example.lk>"
ADMIN_EMAILS=info@ank.tech        # comma list; seed/make-admin promotes these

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

# ── Upstash Redis (rate limiting)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

## 5. Rendering & caching strategy
| Route type | Strategy |
|---|---|
| `/`, `/[lang]`, `/[lang]/al`, stream/subject/grade pages | Static + **ISR** (`revalidate = 3600`) + `generateStaticParams` for langs/streams/grades/subjects |
| Resource lists | Server Component query, cached with `unstable_cache`/`"use cache"` tag `resources:<subjectId>`; admin publish calls `revalidateTag` |
| `/account`, `/checkout`, `/admin/*` | Dynamic, no cache |
| `/api/download/*`, `/api/package` | Dynamic, `Cache-Control: no-store` |
| Free PDFs on CDN | `Cache-Control: public, max-age=31536000, immutable` (keys include a content hash so updates get new keys) |

## 6. Request flows (summary)
```
Free download:   tap → /api/download/:id → ratelimit → resource.isPaid=false → 302 → files.<domain>/<key>
Paid download:   tap → /api/download/:id → requireUser → Entitlement exists → (watermarked copy exists? else build) → presign 90s → 302
Package ZIP:     select → POST /api/package {ids|range} + Turnstile → only free ids → hash → cached? presign : build → presign
Purchase:        Buy → /checkout/:id (login) → POST /api/checkout → Order PENDING + hash → auto-submit form to PayHere
                 PayHere → POST /api/payhere/notify → verify md5sig+amount → Order PAID + Entitlement
                 PayHere → redirect /payment/return?order_id → page polls order status → shows "Download"
```

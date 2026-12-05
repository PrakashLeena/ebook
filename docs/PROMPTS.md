# Claude Code — Paste-Ready Phase Prompts

**How to use**
1. Open a terminal in `E:\ebook\website` and run `claude`.
2. Paste **one phase at a time**. Wait until it finishes, run `npm run dev` and check, then paste the next.
3. If something breaks: paste the error and say *"fix this, keep to CLAUDE.md"*.
4. Commit after each phase: `git add -A && git commit -m "phase N"`.

Before Phase 1, have ready (you can fill `.env.local` later, but Phase 4/6 need them):
MongoDB Atlas URI · Cloudflare R2 (2 buckets + API token) · Turnstile site/secret keys · PayHere **sandbox** merchant ID + secret · Resend API key · Google OAuth client (optional, admin sign-in only).

---

## Phase 1 — Scaffold & foundations
```
Read CLAUDE.md and docs/01-architecture.md fully.

Scaffold the project in the CURRENT folder (do not create a subfolder; keep CLAUDE.md, docs/ and the keyword .txt file):
- Latest stable Next.js App Router + TypeScript strict + Tailwind v4 + ESLint, src/ directory, @/* alias.
- Install: mongoose zod better-auth @aws-sdk/client-s3 @aws-sdk/s3-request-presigner @aws-sdk/lib-storage archiver pdf-lib nanoid lucide-react react-hook-form @hookform/resolvers server-only; dev: vitest tsx @types/archiver.
- Create the exact folder structure from docs/01-architecture.md §3 (empty files with TODO comments are fine for later phases).
- Create .env.example exactly as §4, and src/lib/env.ts that validates env with Zod (server vars separate from NEXT_PUBLIC vars).
- Add scripts: dev, build, start, lint, typecheck (tsc --noEmit), test (vitest), seed (tsx scripts/seed.ts).
- Add globals.css with the design tokens from docs/03-ui-design.md §1.1 and next/font setup for Noto Sans + Noto Sans Sinhala + Noto Sans Tamil.
- Add next.config.mjs with the security headers from docs/06-security.md §7 (build the R2 domain from env) and poweredByHeader:false.
- .gitignore must exclude .env*, except .env.example. git init.
Finish with lint + typecheck + build passing, then summarise.
```

## Phase 2 — Database models, dictionary, label generator, seed
```
Read CLAUDE.md and docs/02-data-model.md fully.

1. src/lib/db/connect.ts — cached Mongoose connection on globalThis; mongoose.set("strictQuery", true) and mongoose.set("sanitizeFilter", true).
2. src/lib/i18n/locales.ts — the enums from §1.
3. All models in §1 (Subject, Category, Source, Resource, PackagePreset, Order, Entitlement, AuditLog, DownloadEvent, DictionaryTerm) with every field, validator, invariant (pre-validate hook for isPaid⇔bucket⇔price) and index listed. User extension fields are added in Phase 4 with auth.
4. src/lib/i18n/dictionary.ts — the full trilingual dictionary from §2 (levels, grades, streams, terms, parts, categories plural+singular, provinces, all A/L, O/L and Grade 6–10 subjects with streams/mediums/grades, key sources incl. DoE, FWC Thondamanaru, Mora, Royal, Visakha, Ananda, Nalanda, Jaffna Hindu).
5. src/lib/i18n/ui.ts — UI strings from §2.7 in ta/en/si.
6. src/lib/i18n/labels.ts — the label/slug/fileName generator from §3, plus tests/labels.test.ts covering the examples in §3 and the rules (no double spaces, no dangling dashes, ascii slug).
7. scripts/seed.ts — idempotent upsert of dictionary terms, subjects, categories, sources, presets (§1.5 list). Then insert ~12 SAMPLE published free resources (fake r2Key under free/sample/...) across A/L Physics, ICT, O/L Maths and Grade 7 Maths in all three mediums so the UI has data. Mark them sample:true so they can be deleted later.
Run tests and seed against MONGODB_URI if set. Lint/typecheck/build must pass.
```

## Phase 3 — Public UI & routing (match the mockup)
```
Read CLAUDE.md, docs/03-ui-design.md and open docs/design/mockup.html — the UI must look like it.

Build every public route from docs/01-architecture.md §3 under src/app (except books/checkout/payment/download/resend-link, which come later):
- "/" medium selector, "/[lang]" level selector, "/[lang]/al" 5 streams, "/[lang]/grade" grades grid — all zero-scroll ChoiceGrid in 100dvh per §3 (with the max-height:560px fallback). Test at 360×640.
- "/[lang]/al/[stream]" subject list (subjects where level=al and streams contains stream, filtered by medium=lang).
- "/[lang]/al/[stream]/[subject]/[[...category]]" with CategoryTabs as links, year-grouped ResourceRow list, YearRangeDownload UI (button can be disabled until Phase 5), paid rows show price + Buy (link to checkout later).
- "/[lang]/ol", "/[lang]/ol/[subject]/[[...category]]", "/[lang]/grade/[grade]", "/[lang]/grade/[grade]/[subject]" with TermTabs + FilterChips (client-side filter, state in search params).
- Header with BackButton (parent route), LangSwitch (3 segmented buttons, same path in other lang), Breadcrumbs. html lang = ta-LK/en-LK/si-LK.
- [lang] layout validates lang (notFound otherwise); unknown stream/subject/grade → notFound. Drafts never shown.
- All text from ui.ts + dictionary. Server Components; client components only for tabs-with-state, chips, year picker, package builder.
- generateStaticParams for langs/streams/grades/subjects; revalidate = 3600; data functions in src/lib/db/queries with cache tags (resources:<subjectId>, catalog).
- Download buttons are <a href="/api/download/:id"> (route built in Phase 5).
Add PackageBuilder UI on stream and O/L pages per §4.1 (POST wired in Phase 5).
Lighthouse-friendly: no client JS on the zero-scroll screens. Lint/typecheck/build must pass. Show me screenshots-worth of description of each route.
```

## Phase 4 — Auth, RBAC & security baseline
```
Read CLAUDE.md and docs/06-security.md fully.

- Better Auth with MongoDB adapter — ADMINS ONLY (public users never log in): Google OAuth + Email OTP (Resend; in dev log OTP to console if RESEND_API_KEY missing). Only ADMIN_EMAILS: reject everyone else BEFORE an OTP is created/sent with the same generic response (Turnstile + rate limits first); user.create / session.create hooks enforce the allow-list too. Extend user with role, banned. Cookie settings per §1 (SameSite=Lax).
- src/lib/auth/session.ts: getSession, requireAdmin, requireAdminPage (server-only).
- Proxy per §2: gates only /admin and /api/admin (/admin/login passes).
- /admin/login page per docs/03-ui-design.md §4.7 with Turnstile before OTP send.
- src/lib/security: turnstile.ts (§6 incl. hostname+action check), ratelimit.ts (§5 MongoDB fixed window + TTL index, hashed ids), origin.ts (§4), audit.ts.
- scripts/make-admin.ts <email>.
- /[lang]/contact page + /api/contact (Zod, Turnstile, rate limit, sends to info@annek.tech via Resend).
- Static pages: terms, privacy, refund-policy (sensible digital-goods drafts, clearly marked "review before launch").
- /admin layout shell with requireAdmin() (empty dashboard for now) and noindex.
Write tests for requireAdmin behaviour (mock session) and non-admin OTP rejection. Lint/typecheck/build must pass.
```

## Phase 5 — R2 uploads, downloads & ZIP packages
```
Read CLAUDE.md and docs/04-downloads.md fully.

- src/lib/r2/client.ts (S3Client with R2 endpoint https://<ACCOUNT_ID>.r2.cloudflarestorage.com, region "auto"), keys.ts, presign.ts.
- POST /api/admin/upload-url (presigned PUT into uploads/tmp, §2).
- Finalise helper: HeadObject, %PDF- magic check, CopyObject to final bucket/key, delete tmp.
- GET /api/download/[id] per §3: free → 302 to public CDN; paid → 403 (paid files are served in Phase 7 via the emailed order link). runtime nodejs.
- src/lib/pdf/watermark.ts with pdf-lib per §3.
- POST /api/package per §4 (Turnstile, limits, free-only, skippedPaid, packageHash cache in bundles/, Mongo lock, archiver store mode → lib-storage Upload, maxDuration 300). Wire YearRangeDownload and PackageBuilder to it with preparing/ready/error states and size/count summary.
- Document the R2 CORS JSON and lifecycle rules in docs/r2-setup.md for me to apply in the Cloudflare dashboard.
Tests: packageHash determinism, free-only filter, range limits. Lint/typecheck/build must pass.
```

## Phase 6 — Admin panel
```
Read CLAUDE.md and docs/07-admin.md fully; mockup screen 8 is the visual reference.

Build every admin screen in §1. Single upload form per §2 with dependent dropdowns, live trilingual label preview (labels.ts), sha256 in browser, presigned upload with progress, duplicate warning, draft/publish. Bulk upload per §3 with the filename parser. Subjects (streams multi-select + primaryStream), categories, sources, presets, dictionary editor (save regenerates titles of affected resources), users (promote/demote/ban), audit log viewer, dashboard stats.
Every action: Zod (shared schema with the form) + requireAdmin first line + audit + revalidateTag. Free↔Paid toggle moves the R2 object between buckets (docs/04-downloads.md §5).
Lint/typecheck/build must pass.
```

## Phase 7 — Store, guest checkout, PayHere & download links
```
Read CLAUDE.md and docs/05-payments.md fully.

- src/lib/payhere/config.ts, hash.ts, verify.ts (constant-time compare) + tests/payhere.test.ts with the vectors in §3.
- /[lang]/books and /[lang]/books/[slug] store pages (docs/03-ui-design.md §4.5).
- /[lang]/checkout/[resourceId] + POST /api/checkout per §4.1 — guest (no login): buyer first/last name, email, phone (Zod), Turnstile, Origin check, price from DB only, HttpOnly checkout cookie (orderId + nonce; only sha256(nonce) stored). Auto-submit hidden form to PayHere.
- POST /api/payhere/notify per §4.2: formData parse, ALL 5 checks, idempotent transaction (PAID + downloadTokenHash + Entitlement keyed by orderId), status mapping incl. chargeback revoke, notifyLog, always 200; email the download link via Resend.
- /[lang]/payment/return (checkout-cookie-bound, polls GET /api/orders/[orderId]/status, shows the link once) and /[lang]/payment/cancel.
- /[lang]/download/[orderId]?t= page + POST /api/orders/[orderId]/download per §5 (constant-time token, 403 for revoked/refunded, cap 5, watermark buyer email + order ID).
- /[lang]/resend-link + POST /api/resend-link per §5.1 (generic answer, strict rate limit, rotates the token).
- Vercel cron /api/cron/expire-orders (CRON_SECRET) + vercel.json.
- Admin orders screen: buyer name/email/phone; per-order refund / revoke / grant / resend-link.
- Tests: token hash + constant-time compare, wrong token 403, cookie-bound return page, limiter TTL behaviour.
- docs/payhere-testing.md: how to test with cloudflared tunnel + sandbox cards.
Lint/typecheck/build/test must pass.
```

## Phase 8 — SEO
```
Read CLAUDE.md and docs/08-seo.md fully, and the keyword file sri_lanka_e_book_master_seo_keywords_trilingual_tanglish_singlish.txt.

- src/config/seo.ts: convert the keyword file into the typed structures in §1 (keep the [INSERT_SEO_KEYWORDS_HERE] marker comment at the top for my own additions), plus subjectKeywords()/gradeKeywords() programmatic generators (section 12 formulas).
- generateMetadata() on every public route per §2 (localized titles/descriptions, canonical incl. shared-subject primaryStream rule, hreflang ta-LK/en-LK/si-LK/x-default, OpenGraph/Twitter, robots noindex rules).
- Dynamic opengraph-image.tsx for subject pages (Noto fonts so Sinhala/Tamil render).
- app/sitemap.ts (from DB, alternates, excludes non-canonical duplicates) and app/robots.ts per §3–4. manifest.ts.
- JSON-LD per §5 (EducationalOrganization, WebSite, BreadcrumbList, CollectionPage/ItemList, Book) with safe serialisation.
- Subject page intro paragraph + "Also searched as" line per §1/§6.
Lint/typecheck/build must pass. Print 3 example <head> outputs (one per language).
```

## Phase 9 — Hardening, tests & deploy
```
Read docs/06-security.md §11 and run the whole checklist. Fix every failure.
- npm audit --omit=dev (fix high/critical), grep .next/static for secrets, try every /api/admin/* as anonymous and USER (expect 401/403), NoSQL-injection payloads on every route (expect 400), paid-download IDOR tests, tampered notify replay test, rate-limit burst test.
- Add Playwright smoke tests: home → ta → al → bio-maths → physics → download link present; zero-scroll check at 360x640 for the 4 primary screens (document.scrollingElement.scrollHeight <= innerHeight).
- Remove sample seed resources option: `npm run seed -- --remove-samples`.
- Write docs/deploy.md: Vercel project settings (Node runtime, env vars, cron), Cloudflare R2 custom domain + cache rule, Turnstile domain, PayHere live switch steps, Google Search Console.
Report the checklist with ✅/❌.
```

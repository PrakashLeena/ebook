# Deploy notes

> Phase 9 turns this into the full deployment guide (Vercel settings, env vars, cron, Turnstile
> domain, PayHere live switch, Search Console). Items collected so far:

## Cloudflare R2 public bucket — switch from r2.dev to a custom domain (required)

Development currently uses the bucket's **`r2.dev`** URL as `NEXT_PUBLIC_R2_PUBLIC_BASE_URL`.
`r2.dev` is rate-limited, not CDN-cached, and not meant for production. Before launch:

1. Cloudflare dashboard → **R2** → `ebook-public` → **Settings** → **Custom Domains** →
   **Connect Domain** → `files.<your-domain>` (the zone must be on Cloudflare).
2. Add a **Cache Rule** for `files.<your-domain>/*`: eligible for cache, respect origin
   `Cache-Control` (objects are uploaded with `public, max-age=31536000, immutable`).
3. Set `NEXT_PUBLIC_R2_PUBLIC_BASE_URL=https://files.<your-domain>` in Vercel (Production) and
   redeploy (the CSP `img-src` and `next/image` allow-list are built from it at build time).
4. **Disable the `r2.dev` URL** on `ebook-public` (Settings → Public access → r2.dev subdomain → Disallow).
5. Confirm `ebook-private` has no custom domain and `r2.dev` disabled.
6. Apply CORS + lifecycle rules from `docs/r2-setup.md` if not done yet.

## Required production environment variables

The server refuses to start if any of these are missing (`src/instrumentation.ts` →
`assertProductionEnv`): `NEXT_PUBLIC_SITE_URL`, `MONGODB_URI`, `AUTH_SECRET`, `RESEND_API_KEY`,
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_URL`,
`UPSTASH_REDIS_REST_TOKEN`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`NEXT_PUBLIC_R2_PUBLIC_BASE_URL`, `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `CRON_SECRET`.

## PayHere + cron

- `PAYHERE_MODE=live` with the **live** merchant ID and the secret issued for the production
  domain (sandbox secrets are per sandbox domain). Local sandbox testing: `docs/payhere-testing.md`.
- `vercel.json` runs `/api/cron/expire-orders` **once a day at 02:00 Sri Lanka time**
  (`30 20 * * *` — cron schedules are UTC; Asia/Colombo is UTC+5:30). Vercel Hobby only allows
  daily crons, and Hobby may fire it any time within that hour. Vercel sends
  `Authorization: Bearer $CRON_SECRET`; set `CRON_SECRET` in the project env.
- **Expiry does not depend on the cron.** Every read of an order (checkout reuse, the return page
  and `/api/orders/[orderId]/status`, the account page, the admin list/filter) uses
  `effectiveStatus()` from `src/lib/payments/expiry.ts`: a PENDING order whose `expiresAt` (2 h) has
  passed is treated as CANCELLED immediately. The cron only persists that status in the DB. A late,
  authentic PayHere payment still completes the order.

## Function limits (Vercel)

- `/api/package` uses `maxDuration = 300` (first build of a large ZIP). Needs a plan that allows 300 s.
- `/api/download/[id]` uses `maxDuration = 120` (first watermarked copy of a paid PDF).

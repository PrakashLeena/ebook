# Scaling & traffic spikes (docs/18 S7)

Owner decisions are marked **[owner]**. Prices change, so check each provider's pricing page
before you buy. The figures below were taken in Dec 2026.

## 1. What is static (S7.1)

The `next build` route table shows that every public browsing page is **ISR** (●: revalidate 1 h,
plus on-demand tags from admin actions). These pages are served from Vercel's CDN, and a
function runs at most once per hour per path:

`/`, `/[lang]`, `/[lang]/al`, `/[lang]/al/[stream]`, subject pages (A/L, O/L, grade),
`/[lang]/al|ol/past-papers`, **year hubs**, `/[lang]/paper/[slug]`, `/[lang]/books/*`,
`/[lang]/elaboration/[slug]`, `/[lang]/practice`, `/[lang]/practice/[slug]`, legal pages, sitemaps.

Personal data comes only from the single batched `GET /api/me` call (`private, no-store`).

These routes are dynamic (ƒ), and each has a reason:

| Route | Why dynamic |
|---|---|
| `/[lang]/account`, `/library*`, `/login*`, `*/elaborations` (sections) | per-student session |
| `/[lang]/checkout/*`, `/download/[orderId]`, `/payment/*`, `/resend-link` | per-order / per-cookie |
| `/[lang]/search` | depends on `?q=` (the search box uses the cached `/api/search-index` instead) |
| `/[lang]/paper/[slug]/opengraph-image` | rendered on demand; now sent with `s-maxage=86400, stale-while-revalidate=604800` |
| `/api/*`, `/admin/*` | APIs / admin |

## 2. CDN (S7.2)

- **Free PDFs and previews** are served from `files.slbook.website` with
  `Cache-Control: public, max-age=31536000, immutable`. This was verified on a 2025 paper and a preview image.
  - Free downloads are direct CDN links (docs/19 T5). They cause no function invocation.
- **ZIP bundles and paid files**: short presigned GETs on the private bucket (ZIP 300 s, paid ≤ 120 s). These are not cacheable by design.
- **Search index** (`/api/search-index`): `public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`.
- **Mobile API** (`/api/v1/*`): `s-maxage=3600, stale-while-revalidate=86400`.
- **DONE (owner, Dec 2026):** Cloudflare Cache Rule on `files.slbook.website` ("Eligible for cache",
  Edge TTL from origin / 1 month) — verified MISS → HIT on a GET; the public `r2.dev` URL is
  disabled; the old `ebook-bay-two.vercel.app` host 308-redirects to `https://www.slbook.website/`.
  (A `curl -I` HEAD still reports `DYNAMIC` — Cloudflare does not cache HEAD; check with GET.)

## 3. Rate limits under load (S7.3)

Before this change, every limited request wrote to MongoDB (one `findOneAndUpdate` per window). Now:

1. **An in-memory pre-check per instance** (`MemoryRateLimiter`, bounded at 5 000 keys) runs first for every limit.
   - One instance never sees more requests than all instances together. So when it rejects, the request is over the global limit for certain, and the rejection costs no DB write.
2. **The hot public limits** are free download, practice start/submit, mobile API and health (`HOT_PUBLIC_LIMITS`).
   - With `RATE_LIMIT_PUBLIC_STORE=memory` they skip MongoDB entirely. The Vercel Firewall then enforces them globally.
   - Auth (OTP), checkout, payments, library, saved, contact and admin always use MongoDB.
3. **The MongoDB pool** per serverless instance went from 10 to **5**, with `maxIdleTimeMS 60 s`.

**[owner] Vercel Firewall — Hobby plan (now).** Hobby allows only **one** rate-limit rule per
project. Project → **Firewall → Configure → + New Rule**:

- Name **public-api-shield**
- If (OR): Request Path *starts with* `/api/download` · *starts with* `/api/v1/` · *starts with*
  `/api/practice/` · *equals* `/api/search-index` · *equals* `/api/health`
- Then **Rate Limit**: Fixed Window **60 s**, **120 requests**, key **IP address**, action **429**

On Hobby, **`RATE_LIMIT_PUBLIC_STORE` stays `mongo`**: this rule is only an outer shield against
floods; the per-route limits in code (MongoDB + in-memory pre-check) stay authoritative.
Sri Lankan mobile networks put many phones behind one IP (carrier-grade NAT), so per-IP limits must
stay generous — a whole school or town can share one address.

**After upgrading to Pro** (several rules allowed) replace it with these five:

| Name | If | Limit |
|---|---|---|
| free-downloads | Request Path *starts with* `/api/download/` **or** Request Path *equals* `/api/download-count` | 30 requests / 60 s |
| practice | Request Path *matches regex* `^/api/practice/[^/]+/(start\|submit)$` | 20 requests / 600 s |
| mobile-api | Request Path *starts with* `/api/v1/` | 120 requests / 60 s |
| search-index | Request Path *equals* `/api/search-index` | 30 requests / 60 s |
| health | Request Path *equals* `/api/health` | 30 requests / 60 s |

Only then set `RATE_LIMIT_PUBLIC_STORE=memory` in the Vercel Production env and redeploy (back to
`mongo` if the rules are ever removed).

## 4. Hosting limits & costs (S7.4 — report only) [owner]

### Measured sizes (after docs/19 T5 compression)

- **23 past-paper PDFs: 136.4 MB served** (was 209.3 MB).
  - That is about **5.9 MB per PDF** on average.
- **Preview images**: page 1 averages **121 KB**, which is what a phone loads first.
- **Slow 4G** (1.6 Mbps): page 1 shows in 3.6–7.3 s. Before compression, pdf.js never showed it within 150 s.

### Expected exam-season traffic (estimate — adjust with real analytics)

| | Normal day | Peak day (results / exam week) |
|---|---|---|
| Visitors | 2 000 | 20 000 |
| Page views (≈ 4 / visitor) | 8 000 | 80 000 |
| Free PDF downloads (≈ 1.5 / visitor) | 3 000 | 30 000 |
| Download bandwidth (× 5.9 MB) | ≈ 18 GB | ≈ 177 GB (≈ 5 TB / month if sustained) |
| Function invocations | ≈ 5 000 | ≈ 50 000 (ISR revalidations, `/api/me`, download-count beacon, practice, checkout) |
| MongoDB writes from downloads | 2–3 per download | same; 1 with `RATE_LIMIT_PUBLIC_STORE=memory` |

Most of the download bandwidth goes through Cloudflare/R2, not Vercel:
- **R2 has no egress fees.**
- Vercel only serves HTML/JS. ISR pages are about 30–60 KB compressed, so a peak day is about 3–5 GB of Vercel transfer.

### Which limit is hit first

1. **Vercel Hobby is for non-commercial use only.**
   - A store that takes PayHere payments needs **Vercel Pro** (about US$20 per member per month, with more included transfer and invocations, and multiple cron jobs).
   - Hobby also allows 1 cron per day.
   - This is a terms issue that applies before any traffic limit.
2. **MongoDB Atlas M0 (free)** allows 500 connections and about 100 operations per second.
   - In a burst on a peak day, for example 50 downloads per second, the rate-limit writes plus the `downloadCount` `$inc` reach about 150 ops/s. That exceeds M0.
   - Connections: with a pool of 5, about 100 warm instances would reach the 500 cap.
   - **For exam season, use a paid tier**: Flex (about US$8–30 per month) or a dedicated M10 (about US$57 per month).
   - Also set `RATE_LIMIT_PUBLIC_STORE=memory` once the Firewall rules are live.
3. **Cloudflare R2**:
   - 10 GB storage is free, then about US$0.015 per GB per month.
   - Class B reads: 10 M per month free, then about US$0.36 per million.
   - At about 1 000 papers (≈ 6 GB PDFs + ≈ 3 GB previews) storage nears the free 10 GB.
   - Reads stay low once the Cache Rule in §2 makes downloads edge hits.

### Rough monthly cost for exam season

| Item | Cost (USD / month) |
|---|---|
| Vercel Pro | about 20 |
| Atlas Flex (or M10) | about 10–30 (or 57) |
| R2 | 0–2 |
| **Total** | **about US$30–80** |

## 5. Load test (S7.5) — DEFERRED

No load test while on Vercel Hobby (it would eat the plan's monthly usage and could pause the
live site). After moving to a paid plan: run `tests/load/k6-spike.js` with **`PEAK=300` only**,
against a **preview deployment whose Preview `MONGODB_URI` is a separate test cluster** filled by
`npm run loadtest:copy -- --apply` — never production.

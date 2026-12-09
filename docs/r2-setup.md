# R2 setup — CORS and lifecycle rules

The app's R2 API token is **object read/write only**. `PutBucketCors` and
`PutBucketLifecycleConfiguration` return `AccessDenied` with that token (checked 2026-11-29), so
apply these two settings once in the Cloudflare dashboard. Do **not** widen the app token to
admin just for this — a leaked admin token could make the private bucket public.

Buckets: `ebook-public` (free PDFs, covers) and `ebook-private` (paid PDFs, watermarked copies,
ZIP bundles, upload landing zone). Names come from `R2_PUBLIC_BUCKET` / `R2_PRIVATE_BUCKET`.

---

## 1. CORS (both buckets)

Needed for the admin uploader (Phase 6): the browser PUTs files straight to a presigned URL.
Downloads don't need CORS (they are plain navigations / 302 redirects).

Dashboard → **R2** → bucket → **Settings** → **CORS policy** → **Add CORS policy** → paste:

```json
[
  {
    "AllowedOrigins": ["https://YOUR-PRODUCTION-DOMAIN", "http://localhost:3000"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type", "content-length"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

- Replace `https://YOUR-PRODUCTION-DOMAIN` with `NEXT_PUBLIC_SITE_URL` (no trailing slash).
- Remove `http://localhost:3000` from the **production** buckets once you no longer upload from a
  local machine (keep it on dev/staging buckets).
- Presigned uploads go to `ebook-private` (`uploads/tmp/`), so that bucket is the one that must
  have this policy; adding it to `ebook-public` too keeps future direct uploads (covers) working.

## 2. Lifecycle rules (ebook-private)

Dashboard → **R2** → `ebook-private` → **Settings** → **Object lifecycle rules** → **Add rule**:

| Rule name | Prefix | Action |
|---|---|---|
| `delete-tmp-uploads` | `uploads/tmp/` | Delete objects **1 day** after creation |
| `delete-old-bundles` | `bundles/` | Delete objects **30 days** after creation |

Also on both rules (if offered): "Abort incomplete multipart uploads after **1 day**".

Nothing under `paid/` or `wm/` may ever get a lifecycle rule (those are purchased files).

## 3. Public access

| Bucket | Setting |
|---|---|
| `ebook-public` | Development: the `r2.dev` URL is enabled and used as `NEXT_PUBLIC_R2_PUBLIC_BASE_URL`. **Production: connect a custom domain (`files.<domain>`) and disable `r2.dev`** — see `docs/deploy.md`. |
| `ebook-private` | **No** public access: `r2.dev` disabled, no custom domain. Objects are only served through presigned GET URLs (paid: 90 s, ZIP bundles: 300 s). |

## 4. Verify

```powershell
npm run seed -- --upload-samples
```

Then, as checked during Phase 5:
- Free sample via `NEXT_PUBLIC_R2_PUBLIC_BASE_URL/<key>` → **200**, `cache-control: public, max-age=31536000, immutable`.
- Paid key via the public URL → **404** (it lives in the other bucket).
- Anonymous GET on the S3 endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com/ebook-private/<key>` → **400**
  (R2 rejects unsigned requests before authorization; the file is never returned).

## 5. Optional: apply with an admin token instead of the dashboard

If you create a short-lived **Admin Read & Write** token, these AWS CLI calls do the same thing
(run once, then delete the token):

```powershell
aws s3api put-bucket-cors --bucket ebook-private --cors-configuration file://cors.json --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
```

```powershell
aws s3api put-bucket-lifecycle-configuration --bucket ebook-private --lifecycle-configuration file://lifecycle.json --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
```

`cors.json` = `{"CORSRules": [ …the rule above… ]}`; `lifecycle.json`:

```json
{
  "Rules": [
    { "ID": "delete-tmp-uploads", "Status": "Enabled", "Filter": { "Prefix": "uploads/tmp/" },
      "Expiration": { "Days": 1 }, "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } },
    { "ID": "delete-old-bundles", "Status": "Enabled", "Filter": { "Prefix": "bundles/" },
      "Expiration": { "Days": 30 }, "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } }
  ]
}
```

## Public bucket: CORS + CDN cache (docs/19 T5.4)

The paper-page preview falls back to pdf.js, which reads PDFs with HTTP range requests. A browser
only lets the page read `Content-Range` when the bucket's CORS policy **exposes** it — without it,
pdf.js downloads the whole file first (the 20–25 s "Loading preview…" measured on 09 Dec 2026).

**R2 → public bucket → Settings → CORS policy** (the app's R2 keys can't change this — dashboard or an admin token):

```json
[
  {
    "AllowedOrigins": ["https://slbook.website", "https://www.slbook.website"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range", "If-None-Match", "If-Modified-Since"],
    "ExposeHeaders": ["Content-Range", "Accept-Ranges", "Content-Length", "ETag", "Content-Disposition"],
    "MaxAgeSeconds": 86400
  }
]
```

**Cloudflare → slbook.website → Caching → Cache Rules → Create rule** "SL Book files: cache everything":
when *Hostname equals* `files.slbook.website` → *Eligible for cache*; *Edge TTL*: ignore origin, 1 month;
*Browser TTL*: respect origin (our objects are `public, max-age=31536000, immutable`).

Check (read-only): `npm run r2:cdn -- --check` — prints the live headers of one PDF twice; expect
`cf-cache-status HIT` on the second and `access-control-expose-headers` listing `Content-Range`.
With `CLOUDFLARE_ZONE_ID` + `CLOUDFLARE_API_TOKEN` (Cache Rules: Edit) and an R2 admin token,
`npm run r2:cdn -- --apply` sets both.

## PDF compression + page images (docs/19 T5)

`npm run pdf:compress -- --dry-run` (needs Ghostscript + qpdf, see `scripts/lib/ghostscript.ts`) writes
`content-qa/compress/index.html` (before → after, dpi, pages, QA images). `--apply` replaces the public
files (new key, `Content-Disposition: attachment`), keeps the originals in `originals/`, and renders
`previews/{id}/{sha8}/{n}.webp` (+ `-480`). New uploads are handled hourly by
`.github/workflows/pdf-compress.yml` (repo secrets: `MONGODB_URI`, `R2_*`,
`NEXT_PUBLIC_R2_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SITE_URL`, optional `CLOUDFLARE_*`).

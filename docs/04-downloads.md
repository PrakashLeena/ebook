# 04 — Files, Uploads, Downloads & ZIP Packages (Cloudflare R2)

## 1. Buckets & keys
| Bucket | Access | Holds | Cache |
|---|---|---|---|
| `ebook-public` | Public **only via custom domain** `files.<domain>` (disable `r2.dev` URL) | Free PDFs, book covers | `public, max-age=31536000, immutable` |
| `ebook-private` | No public access | Paid PDFs, watermarked copies, ZIP bundles | n/a (presigned only) |

Key scheme (`src/lib/r2/keys.ts`) — include a content hash so a replaced file gets a new URL and CDN never serves stale:
```
public:  free/{level}/{subjectSlug}/{medium}/{year|grade-N}/{sha8}-{part}.pdf
         covers/{resourceId}-{sha8}.webp
private: paid/{resourceId}/{sha8}.pdf
         wm/{orderId}/{resourceId}.pdf            # watermarked copy per order
         bundles/{packageHash}.zip                # cached packages (lifecycle rule: delete after 30 days)
         uploads/tmp/{uuid}.pdf                   # presigned PUT landing zone (lifecycle: delete after 1 day)
```
R2 **CORS** on both buckets: allow `PUT` from `NEXT_PUBLIC_SITE_URL` (+ `http://localhost:3000` in dev), headers `content-type`, max-age 3600.
R2 **lifecycle rules**: `uploads/tmp/` 1 day, `bundles/` 30 days.

## 2. Admin upload (presigned PUT)
```
Admin form → POST /api/admin/upload-url { fileName, size, mime, sha256 }
   server: requireAdmin · zod (mime ∈ pdf|zip|webp, size ≤ 200 MB) · rate limit
   → key = uploads/tmp/{uuid}.{ext} in PRIVATE bucket
   → presigned PUT (ttl 600 s, ContentType + ContentLength signed)
Browser PUTs file directly to R2 (progress bar via XHR upload.onprogress)
Admin clicks Save → POST /api/admin/resources { ...metadata, tmpKey }
   server: HeadObject(tmpKey) → verify size/mime; read first 5 bytes == "%PDF-"
         → CopyObject to final key (public or private bucket per isPaid) → DeleteObject(tmpKey)
         → create Resource with generated labels → audit log → revalidateTag
```
- sha256 computed client-side (Web Crypto) → server warns on duplicate (`sha256+medium` index).
- **Bulk upload**: same flow, many files; admin sets shared metadata once (medium, level, subject, category, source) and per-row year/part via a small table (filename parser suggests `2023`, `ms`, `p1`, `p2`).

## 3. Single download — `GET /api/download/[id]`
```
zod: id is ObjectId
rate limit: 30/min per IP, 300/day per IP (free)
resource = published only (else 404 — never reveal drafts)
if !isPaid:
   DownloadEvent.create; $inc downloadCount (fire-and-forget)
   302 → `${PUBLIC_BASE}/${r2Key}`  (Cache-Control: no-store on the 302)
if isPaid:
   403 (page navigation → /[lang]/checkout/[id]) — paid files are never served on this route
```

### 3.1 Paid download — emailed link (no login; docs/05-payments.md §5)
```
GET  /[lang]/download/[orderId]?t=<token>      page: check only, never spends a download
POST /api/orders/[orderId]/download  (form: t, lang)
   Origin check · zod (orderId, 43-char token) · rate limit 10/min, 60/day per IP
   order = Order.findOne({ orderId }); ent = Entitlement.findOne({ orderId })
   decideDownloadAccess: sha256(t) == order.downloadTokenHash (timingSafeEqual) && PAID && !ent.revoked  else 403
   if ent.downloadsUsed >= resource.maxDownloadsPerPurchase → 429 with friendly message + contact email
   key = resource.watermark ? ensureWatermarked(orderId, resource, order.buyer.email) : resource.r2Key
   atomic $inc downloadsUsed (only while < cap)
   url = presignGet(PRIVATE, key, ttl=R2_PRESIGN_GET_TTL, ResponseContentDisposition=`attachment; filename="${fileName}"`)
   DownloadEvent { orderId }; 303 → url
```
- Presigned URL is generated per request and expires in 60–120 s, so a shared link dies almost immediately.
- `ensureWatermarked` (`src/lib/pdf/watermark.ts`): if `wm/{orderId}/{resourceId}.pdf` exists → use it; else stream original from R2 → `pdf-lib` stamp every page footer: `Licensed to {email} · Order {orderId} · e-book` (light grey, 8pt) + set PDF metadata (Author/Subject) → upload → use. Run with `export const maxDuration = 120` and `runtime = "nodejs"`.

## 4. Year-range ZIP & Custom Package — `POST /api/package`
Body (zod, discriminated union):
```ts
{ kind: "range",   subjectId, medium, categoryId, fromYear, toYear, turnstileToken }
{ kind: "package", level: "al"|"ol", stream?, subjectIds: string[1..6], medium,
  mode: "single"|"range", year?, fromYear?, toYear?, categoryId? /* default past-papers */, turnstileToken }
```
Rules:
1. Verify Turnstile (server-side) → rate limit 5/10 min per IP, 30/day.
2. `toYear - fromYear ≤ 15`; resolved files ≤ 150 and total ≤ 600 MB (else 413 with "narrow your range").
3. Query **published, free** resources only. Paid matches are returned separately as `skippedPaid: [{id,title,price}]` so the UI can show "Buy separately".
4. `ids = sorted resource ids`; `packageHash = sha256(ids.join(",") + ":" + maxUpdatedAt)`.
5. If `bundles/{packageHash}.zip` exists (HeadObject) → presign (ttl 300 s) → return `{ url, fileCount, sizeBytes, skippedPaid }`.
6. Else build: `archiver("zip", { store: true })` (PDFs don't compress — store is faster) piped into `@aws-sdk/lib-storage` `Upload` (multipart) to `bundles/{packageHash}.zip`; each entry streamed from R2 `GetObject`. Folder layout inside ZIP:
   ```
   e-book_AL_Maths-Trio_2020-2023_SI/
     Combined-Maths/2020/...pdf
     Physics/2021/...pdf
     README.txt   (source: e-book, site URL, generated date)
   ```
7. Use a Mongo lock doc `{_id: packageHash, lockedUntil}` so two simultaneous identical requests don't build twice (second waits/polls).
8. `export const maxDuration = 300`, `runtime = "nodejs"`. Response is JSON with the presigned URL; the client then sets `window.location.href = url` to start the download (no large bodies through the function).

## 5. Free ↔ Paid toggle
Changing `isPaid` → server copies the object to the other bucket, updates `bucket` + `r2Key`, deletes old object, purges CDN URL (Cloudflare API, optional) and invalidates bundle cache (bundle hashes include `maxUpdatedAt`, so they naturally miss).

## 6. Client UX
- Single download button = plain `<a href="/api/download/:id">` (works without JS, native download manager on Android).
- ZIP button: `fetch` POST → show "Preparing…" → on success navigate to URL. Show file count + size before starting.
- Show sizes everywhere (users are on mobile data).

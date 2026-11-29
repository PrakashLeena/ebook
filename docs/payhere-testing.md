# Testing PayHere locally (sandbox + cloudflared tunnel)

PayHere must reach `/api/payhere/notify` over the internet, and its merchant secret is
**domain-specific**. So local testing runs through a public HTTPS tunnel, and the sandbox app is
registered for that tunnel's domain. Nothing about the tunnel is hard-coded: every origin check
reads `NEXT_PUBLIC_SITE_URL` / `AUTH_URL`.

## One-time setup

1. **Sandbox merchant** — sign up at <https://sandbox.payhere.lk> (separate from live).
2. **cloudflared** — install once:
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```

## Each testing session

1. Start the tunnel (keep this window open):
   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```
   It prints a URL like `https://<random-words>.trycloudflare.com`. A **quick tunnel gets a new
   URL every time it starts** — repeat steps 2–3 when it changes (or create a named tunnel with a
   fixed hostname to avoid this).
2. In the **PayHere sandbox** dashboard → *Integrations* → *Add Domain/App*: add the tunnel's
   hostname (no `https://`), wait for it to be approved, and copy the **Merchant Secret** shown
   for that domain. Your **Merchant ID** is on the same page.
3. In `.env.local` (never committed):
   ```bash
   NEXT_PUBLIC_SITE_URL=https://<random-words>.trycloudflare.com
   AUTH_URL=https://<random-words>.trycloudflare.com
   PAYHERE_MODE=sandbox
   PAYHERE_MERCHANT_ID=<sandbox merchant id>
   PAYHERE_MERCHANT_SECRET=<secret for that domain>
   CRON_SECRET=<any long random string, for the cron test>
   ```
4. Restart `npm run dev` (Next reads env at start; `NEXT_PUBLIC_*` is inlined).
5. Open **the tunnel URL**, not `localhost` — the login cookie belongs to the host you log in
   on, and PayHere sends the buyer back to the tunnel URL.

What the app derives from those two variables:

| Where | Uses |
|---|---|
| Better Auth `trustedOrigins` / `baseURL` | site URL + `AUTH_URL` (+ localhost in dev) |
| Origin check on POST routes (`src/lib/security/origin.ts`) | site URL + `AUTH_URL` (+ localhost in dev) |
| Turnstile hostname check | host of the site URL (skipped only for Cloudflare's test keys) |
| `next.config.mjs` `allowedDevOrigins` | non-localhost hosts of site URL / `AUTH_URL` |
| PayHere `return_url`, `cancel_url`, `notify_url` | site URL |

With real Turnstile keys, also add the tunnel hostname to the Turnstile widget's domains
(with the test keys from development this isn't needed).

## Buying with a sandbox card

1. Log in on the tunnel URL; make yourself admin if needed: `npm run make-admin -- you@example.com`.
2. Open a paid item (e.g. `/en/books` → the Rs. 500 sample, or the Rs. 350 MCQ item on
   `/en/al/bio-maths/physics`) → **Buy** → **Pay Rs. … with PayHere**.
3. On the sandbox page pay with a PayHere **sandbox test card** (from PayHere's sandbox docs —
   e.g. Visa `4916217501611292`, MasterCard `5307732125531191`, any future expiry, any CVV,
   any name). These only work on sandbox.
4. Watch the dev-server console for one line per notification:
   `payhere notify { orderId, statusCode, found, checks: {...}, action }` — it never contains
   the secret or the raw payload.
5. You land on `/[lang]/payment/return?order_id=…`, which polls until the order is PAID and
   then shows **Download** (a watermarked copy; footer "Licensed to <email> · Order <id>").
6. Cancel flow: on the PayHere page click *Cancel* → `/[lang]/payment/cancel` → the order stays
   PENDING until `expiresAt` (2 h), then reads as CANCELLED everywhere (the daily cron persists it); no entitlement.

## Scripted checks

Forge notifications against your own sandbox order (refuses to run when `PAYHERE_MODE=live`):

```powershell
npm run payhere:notify -- EB-xxxxxxxxxxxxxxxx --tamper-amount 1.00
```
→ rejected (signature fails), order unchanged, admin → Orders shows the call with **signature INVALID**.

```powershell
npm run payhere:notify -- EB-xxxxxxxxxxxxxxxx
```
Run twice → still exactly one Entitlement (idempotent).

Cron (expires PENDING orders older than 2 h):

```powershell
curl.exe -i http://localhost:3000/api/cron/expire-orders
```
→ 401.

```powershell
curl.exe -i -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/expire-orders
```
→ `{"ok":true,"expired":N}`.

## Admin

`/admin/orders` → open an order: notify log (with INVALID signatures in red), **Mark refunded +
revoke access**, **Revoke access only**; the *Grant or revoke access* card gives anyone free access
by email. All of these are in `/admin/audit`. Money is refunded in the PayHere dashboard.

## Going live

Switch `PAYHERE_MODE=live`, use the **live** merchant ID and the secret for the production
domain, and set `NEXT_PUBLIC_SITE_URL` / `AUTH_URL` to the production URL (see `docs/deploy.md`).

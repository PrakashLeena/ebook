# 05 — Payments and student-owned library access

## 1. Payment boundary

Paid checkout requires a signed-in student account. The server loads the published, paid,
page-ready resource and its price; buyer name, email and phone come from the verified profile.
If the profile has no phone number, checkout asks for it and stores it on the account. The
browser never supplies the amount or PayHere hash.

The server creates a random `EB-…` order in `PENDING`, linked to `userId`, with a snapshot of
the item, price, buyer details and checkout language. The PayHere form contains the server-made
merchant fields, URLs and hash. Checkout is rate limited and checked by Turnstile.

## 2. PayHere signatures (unchanged)

The PayHere notify handler remains the only authority that can mark an order paid. It continues
to validate the notification with the existing implementation in `src/lib/payhere/verify.ts`:

1. Recompute the uppercase MD5 signature from `merchant_id`, `order_id`, `payhere_amount`,
   `payhere_currency`, `status_code`, the configured merchant secret's MD5, and the received
   `md5sig`; compare the signatures using the existing constant-time check.
2. Independently require the configured merchant id, exact formatted order amount, currency,
   and a recognized status code to match the stored order.
3. Only a verified successful status can transition a non-paid order to `PAID`. That transition
   and the order's entitlement upsert run transactionally. Replays do not create another
   entitlement or send another receipt.

The webhook remains exempt from browser Origin checks because PayHere is server-to-server. It is
rate limited, returns PayHere's expected generic response, and logs only safe verification
metadata. Do not loosen signature checks or trust the browser return/cancel URLs as payment proof.

## 3. Entitlements and receipts

An entitlement is owned by a student and references the paid resource and order:
`{ userId, resourceId, orderId, revoked, lastReadPage }`. `orderId` is unique. Successful
payment sends a non-secret library receipt linking to `/{lang}/library`; no download token or
paid file URL is emailed.

Refunds, chargebacks and admin revocations revoke the associated entitlement. Admin grants and
revocations remain audited. A refund or revoked entitlement immediately blocks the library
metadata and page APIs.

## 4. Browser return and order status

Return/cancel/status pages are informational only; they do not prove payment. Any order status
lookup must establish that the current signed-in user owns the order. The response exposes no
download token, private storage URL, or other bearer secret. Payment status changes only after
the verified notification.

## 5. Paid page assets

Each paid resource has `pageCount`, `pagesPrefix`, `pagesReady` and `pageWidths`. The original
PDF stays in private storage for admin re-rendering only and is never served to students. Admin
upload renders page variants at 800 and 1400 pixels, stores WebP objects under the resource's
private `pages/{resourceId}/{sha8}/` prefix, then finalizes readiness after checking the expected
objects. Paid publication is rejected until `pagesReady` is true.

The library page route streams private page bytes through the app; it must never return a
presigned storage URL. See docs/06-security.md for ownership, device, rate-limit and cache
requirements. Legacy paid download, resend and token routes/pages return `410 Gone`; do not
reintroduce them.

## 6. Historical guest orders

After a student account is created, historical guest orders are attached by normalized buyer
email. The operation is safe to rerun. Run `npm run migrate:student-orders` to reconcile existing
records; the migration must remove legacy checkout/download token material as those credentials
are no longer used. Never attach an order based on an unverified email supplied by a client.

## 7. Operational checks

- Confirm a pending order remains pending until PayHere sends a valid notification.
- Modify each signature/merchant/amount/currency/order field and confirm no entitlement is
  created; replay a valid notification and confirm idempotency.
- Verify only the owner can see the order state and library item; refund/revoke blocks access.
- Confirm receipt email contains only a library link and no paid download URL or token.
- Confirm old paid download URLs return 410 and private page objects are inaccessible directly.
- Run locally available checks in CI. A real PayHere transaction, database migration against
  production data and device behavior require their respective configured environments.

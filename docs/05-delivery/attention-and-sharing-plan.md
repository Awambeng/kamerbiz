# Payment reminders, weekly summaries and agent sharing

## Order and scope

1. Grouped in-app commission reminders for owners and agents, with account preferences, idempotent scheduling, current permission checks and links to existing payment ledgers. No outbound messages or automatic transfers.
2. Owner weekly review of the last complete Monday–Sunday week in Africa/Douala, compared with the preceding week, alongside clearly separate current attention items. Sales follow existing verified-sales/refund rules; summaries do not claim profit.
3. Read-only agent sharing kit: current seller-controlled product details, a ready-made caption and downloadable branded PNG with the existing referral URL as a QR code. Agents cannot set prices, seller details or commissions. Rendering never fetches arbitrary image URLs.
4. Focused authorization, scheduler concurrency/retry, stale availability, image-fetch failure and sensitive-document regression, followed by full regression and final-commit CI.

Reminders are at most one per recipient/shop/day. Due tomorrow/today are eligible; continuing overdue balances are reminded weekly, with a first reminder after downtime. Resolved balances do not produce new reminders. Notifications use current scoped data and show when no payment remains due. Owner summaries are once per completed week/shop and avoid empty new-shop notifications. Both features support English/French and independent opt-out preferences. New kinds stay in-app even when generic notification email is configured.

Weekly financial figures are calculated when viewed, so later refunds remain consistent with reports. Stock, payment review and commission attention are labelled as current. Notification links recheck present owner/agent access. Nothing depends on a customer consenting to marketing.

Sharing uses only eligible product IDs and server-side price/seller data. Cards include seller identity, current price, a referral QR and a note to check the latest shop price. Managed product images use bounded S3 reads; unavailable/external/invalid images fall back to an initial illustration. No ID evidence, customer contact or commission terms enter public marketing materials. Tests decode the QR and follow the existing attribution path.

## Delivery evidence

All four stages above are implemented and locally verified. The [21 December checkpoint](pilot-readiness.md#21-december-2026-reminders-weekly-review-and-sharing-checkpoint) records actual regression results and remaining external/manual gates. The [manual guide](manual-pilot-testing.md#part-2-owner-vendor-tests) and the [agent sharing kit cases](manual-pilot-testing.md#sharing-kit) contain the new guided cases. Production setup, real-provider sending and owner acceptance are not inferred from synthetic regression.

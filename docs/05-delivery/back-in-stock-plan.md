# Back-in-stock alerts

Customers can request one email alert from a sold-out product's direct page,
without signing in. The available-stock catalogue stays unchanged. The request
requires explicit consent and an email confirmation before activation. Opening
a link never confirms or cancels anything; both actions require a button press.

The existing application SMTP sender delivers confirmation and availability
messages. No WhatsApp or marketing enrollment is implied. The form is available
only when email sending is enabled. Anonymous requests receive the same response;
confirmation requests have per-address and global limits. Subscriber addresses
and bearer links are never exposed to vendors or other customers.

A background worker checks confirmed, unexpired subscriptions against current
product visibility and stock. It sends one notification, does not reserve stock,
and reuses the existing eight-attempt bounded backoff policy. Delivery is at least
once: SMTP acknowledgement or database commit loss can cause a duplicate. Every
issued unsubscribe link remains valid, including links from uncertain attempts.
Only token hashes are persisted.

Unconfirmed requests expire after 24 hours. Active alerts expire after 90 days.
Sent/cancelled records are removed after 30 days (or earlier subscription expiry), and anti-abuse request hashes
after 24 hours. A fresh request for a later stockout requires confirmation again.

Automated integration checks cover consent, confirmation expiry, unsubscribe, visibility and tenant scope,
rate limits, concurrent/duplicate sends, stock changes, SMTP failure and retries,
and the complete mobile guest subscription-to-restock journey with local SMTP.
Tests use fictional recipients and the isolated inbox. See the [manual cases](manual-pilot-testing.md#one-time-back-in-stock-alerts) before pilot acceptance.

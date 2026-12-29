# Selling, payment review and refunds

## Vendor workflow

1. Open your business workspace, add the products and stock quantities you can supply, and set the delivery fee. A store accepts one vendor per checkout.
2. In Payments, configure the recipient name and phone for MTN Mobile Money or Orange Money. Enable a method after checking the recipient details. Share the store URL with customers.
3. A guest checkout reserves available units for 15 minutes and snapshots your recipient details, prices, quantities and total. The shopper sees the recipient and payment instructions after the reservation succeeds. Payment evidence submitted before expiry keeps the reservation active during review.
4. Compare the amount, recipient and time with the transfer in your own merchant account. An owner or manager verifies the payment or rejects it with a reason. Verification starts preparation on stock-reserved orders. Rejection grants another 15 minutes to resubmit, after which the unpaid reservation can expire and release stock.
5. For pickup, mark the order ready for pickup, then completed. For delivery, mark it dispatched, then delivered. The guest can check progress using the private tracking link.
6. When issuing a refund, pay the customer directly and record the external payment reference, reason, amount and affected line. Use the delivery-fee allocation for a refunded delivery charge. Enter a returned quantity only for units you can put back on sale. The refund record credits stock by exactly that quantity.

## Payment review

Payment methods and payments are under `/api/v1/businesses/{businessId}`. Bearer authentication and a business membership are required. Owners configure payment methods. Owners and managers review payments. Staff can view payment history and receipts for their business.

| Request                                         | Purpose                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /payment-methods`, `PUT /payment-methods`  | Read or configure an enabled or disabled payment number                                          |
| `GET /payments`                                 | List submitted attempts, vendor decisions, reasons and duplicate indicators                      |
| `POST /payments/{submissionId}/review`          | Record `VERIFIED` or `REJECTED` with a reason for rejection                                      |
| `GET /payments/{submissionId}/evidence`         | Retrieve the receipt from private object storage with membership authorization                   |
| `GET /orders`                                   | Read fulfilment and financial status, order item IDs, original totals and recorded refund totals |
| `GET /orders/{orderId}/history?page=0`          | Read a page of 50 order, fulfilment, payment and refund events, newest first                     |
| `PATCH /orders/{orderId}/fulfilment?status=...` | Advance a verified, accepted order through the applicable fulfilment states                      |

An attempt receives a duplicate indicator when another order at the same business uses identical receipt bytes. Repeated attempts for one order are excluded. The comparison applies to uploads captured from migration V600 onwards. The flag prompts manual investigation and creates no automatic payment decision. A public submission response omits information about other shoppers' evidence.

The holder of the private tracking link can retrieve the same event types at `GET /api/v1/public/orders/track/{token}/history?page=0`. Timeline entries expose the event kind, status, time and any recorded amount. Actor IDs and receipt files stay in the vendor workspace.

## Refund recording API

Owners and managers can read the refund ledger. Owners and managers with the refund grant can record refunds at `/api/v1/businesses/{businessId}/orders/{orderId}/refunds`. GET returns ledger entries in reverse chronological order. POST accepts one allocation per request. The following example records a synthetic merchandise refund for one returned unit.

```json
{
  "requestKey": "18eeef2c-8be9-42e1-9b81-856fec4d0ad6",
  "orderItemId": "f050f80d-9acd-485e-bf41-70094c50bdef",
  "amount": 1500,
  "returnedQuantity": 1,
  "reference": "SYNTHETIC-REFUND-001",
  "reason": "Item returned to stock"
}
```

Use a new request key for each allocation. Retry a failed connection with the same key and exact payload. Assign a merchandise allocation to its order item ID and a delivery allocation to a null item ID with zero returned units. A transfer that covers multiple lines can use the same real-world reference across those lines. Each allocation is committed independently. On a connection failure, fetch the ledger and retry any outstanding allocations.

A stock-only return uses a positive returned quantity, zero amount and an external return reference. The ledger keeps the stock movement separate from any later monetary refund. Only vendor-verified charges can be refunded. The server locks the order during recording, caps the cumulative amount at the original line or delivery charge, and caps restocking at the purchased quantity. A fully refunded order awaiting fulfilment closes as cancelled. Completed orders retain their fulfilment history. Customer tracking and vendor order views expose the sum of recorded refunds as `refundedAmount`. The verified payment and original order values remain available for reconciliation.

## Sales reporting

The summary accepts `period=DAY|WEEK|MONTH|ALL` and an optional ISO `date`. Periods use Africa/Douala time. Weeks start on Monday. The date selects the containing period. Owners can download either a summary or a detailed order file.

`GET /api/v1/businesses/{businessId}/sales-summary` returns a consistent snapshot for the selected business. All amounts are XAF. Gross revenue sums vendor-verified orders including delivery. Net revenue subtracts recorded refunds. Average order value divides net revenue by the number of verified orders, including fully refunded orders. Completed counts follow fulfilment and payment counts follow the separate payment status.

The ten highest-revenue products are ranked by verified merchandise value less allocated refunds. Product units exclude units recorded as returned to stock. Inventory counts include active, unmoderated products. An unavailable product has zero sellable stock, and low stock means one through five sellable units.

The workspace uses compact tables with details opened from a record reference. Payment methods are in a separate disclosure. Order details contain fulfilment and refund actions.

For workspace lists, `GET /orders/page?page=0` and `GET /payments/page?page=0` return `entries` and `hasNext`. Both accept optional `search`, `status` and `focus` parameters. Search and status are applied before pagination. Order search covers reference, customer name and phone. Payment search covers the order reference. A focused record takes precedence over the other filters and still requires business authorization. Pages contain at most 25 records and sort by most recent first with an ID tie-breaker. The original list endpoints remain available for older clients.

The workspace overview uses `GET /api/v1/businesses/{businessId}/overview`. It counts new orders, accepted orders, pending payments and active stock alerts across the business and returns up to five recent orders and five products needing restock. Its 30-day sales figure is the original total of verified orders placed during that rolling period. Use the lifetime sales report for net sales after refunds.

### Checkout holds and spam

A new online order starts as a 15-minute checkout hold: order status `NEW`, payment status `UNPAID` and a reservation expiry. A hold stays private to the customer. It sends no notification at creation, and an expiry or cancellation that never had a payment sends no notification either. The vendor is notified when the customer submits a payment. Holds are left out of the order list, its search and status filters, the dashboard new-order count and the recent-order block; a focused record still opens. One phone number keeps at most three live holds at a shop, and a fourth checkout returns `429 TOO_MANY_PENDING_ORDERS`.

## Team access

The API checks the active user's shop membership on every request. Owners manage team access, commissions, payment recipients and customers. Managers handle daily operations and payment verification, with optional refund and report-export grants. Staff handle orders. See the [current permission matrix](../05-delivery/reporting-team-retention-plan.md).

Under `/api/v1/businesses/{business}/team`, GET lists members and pending invitations. POST to `/invitations` creates or replaces an invitation. DELETE to `/invitations/{id}` revokes it. PATCH or DELETE to `/members/{id}` changes or removes a non-owner. The authenticated recipient posts the token to `/api/v1/team/accept`. Only a verified email account without the `AGENT` platform role can accept, because sales agents use a separate account for shop work. A refusal returns `403` with a `code` field: `AGENT_ACCOUNT` tells the page that the account is a sales agent, and `VERIFIED_EMAIL_REQUIRED` asks for email verification. The join page shows one sentence for each code.

Under `/api/v1/businesses/{business}/customers`, GET supports search, segment and zero-based pages of 25. GET `/{customer}` returns paged order history. PUT `/{customer}/orders/{order}/contact` corrects directory matching. PUT `/{customer}/whatsapp-preference` records the latest choice and source. PUT `/follow-up-days` sets the shop interval. POST `/{customer}/follow-ups?action=CONTACTED|DISMISSED` records an eligible action. GET `/insights?month=YYYY-MM` returns monthly counts and associated revenue. All customer endpoints require the shop owner.

### Sharing an order with the customer

Checkout and the vendor order dialog offer a WhatsApp draft addressed to the checkout phone number, plus a copy action for other channels. The draft includes the shop, order reference, items, quantities, original total and a read-only status link. The sender reviews the recipient and sends the message. KamerBiz does not record delivery. Existing orders also receive a status link.

The shared page reads `GET /api/v1/public/orders/status/{key}`. Anyone holding the link can see the order reference, status, fulfilment progress, payment status and recorded refund total. The independent checkout token continues to authorize payment submissions and unpaid cancellation.

### Sales CSV downloads

Owners and managers with the export grant can call `GET /api/v1/businesses/{businessId}/sales-report.csv` with `period=DAY|WEEK|MONTH|ALL`, optional ISO `date`, and `type=SUMMARY|ORDERS`. Summary includes the business, inclusive date range, order counts, verified sales, refunds and net sales in XAF. Orders includes every matching order in creation order and its Online or Shop sales channel, without customer contact details. Both use a repeatable-read snapshot. Revenue is verified sales, including delivery, less recorded refunds allocated to the original order date. Dates follow Africa/Douala and weeks start on Monday.

### Optional WhatsApp automation

Owner routes under /api/v1/businesses/{businessId}/whatsapp provide GET settings, PUT verified connection credentials, PATCH automation switches and DELETE disconnect. GET /messages provides history in pages of 25. POST /messages/{id}/retry retries definitive request failures. Customer GET/POST /api/v1/public/orders/track/{token}/whatsapp checks availability and records consent for one summary. Meta uses GET/POST /api/v1/public/whatsapp/webhook for challenge verification and signed delivery/opt-out events. See the [setup and delivery semantics](../05-delivery/whatsapp-setup.md).

### Product photo galleries

Products retain their existing imageUrl cover and expose ordered imageUrls. Existing single-photo products appear as a one-photo gallery. Additional photos are stored in product_photo. Owner and manager photo changes use the existing validated upload and bulk-upload endpoints, followed by PUT /api/v1/businesses/{businessId}/product-images/{productId}/gallery with imageUrls and expectedImageUrls. The first URL is the cover. An empty array removes all photos. The limit is ten images per product, with no duplicates. Newly attached URLs must belong to the shop. Stale gallery edits return 409.

Product mutations lock the product. Unchanged gallery entries survive normal product edits and the existing cover-assignment flow. Upload deletion and durable cleanup check both covers and gallery references before deleting an object. The public store response includes the ordered gallery. Product details provide thumbnail, arrow, keyboard and native horizontal swipe navigation.

## Owner setup checklist

`GET /api/v1/businesses/{businessId}/setup` requires an active OWNER membership and returns `profileReady`, `productReady`, `paymentReady` and `saleCompleted` booleans from a consistent read snapshot. Profile readiness requires a nonblank city and phone or WhatsApp number. Product readiness requires an in-stock, nonarchived, unmoderated product. Payment readiness requires an enabled vendor payment method. Sale completion requires a completed, verified order whose total exceeds its recorded refunds. All checks are scoped to the requested shop. This read-only guidance does not change checkout rules or persist onboarding flags. See the [first-sale manual cases](../05-delivery/manual-pilot-testing.md#first-sale-setup-checklist).

## Physical shop sales

Owners and managers use **Orders → Record a sale** for paid purchases already handed over in the shop. These orders use `channel=SHOP`; historical and public checkouts use `ONLINE`. A shop sale is immediately payment-verified and completed, with pickup fulfilment and no delivery charge or reservation. Recording confirms the merchant's assertion about payment and handover. Online payment evidence remains in the existing Payments review queue. Shop payment receipts are available through Orders.

All endpoints below are under `/api/v1/businesses/{businessId}/shop-sales`:

| Endpoint                       | Purpose                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /products?search=&page=0` | Owner/manager picker of available, nonarchived, unmoderated shop products; 25 rows and `hasNext`.                                           |
| `POST /preview`                | Validate a basket and return current totals, per-line commission, agent display identity and `quoteKey`.                                    |
| `POST /`                       | Record `{sale,requestKey,quoteKey,paymentReceived:true}` atomically. A matching key replays its original receipt; changed data returns 409. |
| `GET /{orderId}`               | Members can inspect their shop's original payment receipt, recorder and commission amount.                                                  |

The sale object contains `items:[{productId,quantity}]`, `paymentMethod` (`CASH`, `MTN_MOMO`, `ORANGE_MONEY`), `paymentReference`, optional `customerName`, `phone`, `note` and `agentCode`. There are at most 50 distinct products and 1–100 units per line. Mobile Money references are required and unique, case-insensitively, among physical sales in the same shop and payment method. This uniqueness does not establish provider authenticity or cross-channel duplicate detection. Prices and commissions are calculated on the server. New picker, quote and receipt monetary fields are decimal strings to preserve exact values in the browser.

A quote fingerprint covers normalized inputs, product prices, line totals, commission terms and agent identity. Saving locks products in the online checkout lock order and rechecks availability, current eligibility and the fingerprint. It snapshots catalogue prices and terms, decrements stock, writes the completed order, immutable receipt data, actor events and payable commissions in one transaction. It creates no browser referral or measured click. Existing refund, stock-return, payout and dispute rules apply. There is no completed-sale edit/delete endpoint. Correct an error with recorded refunds/returns and a replacement sale.

The browser keeps an uncertain request and its quote in the current tab's session storage until a definitive response. Retrying preserves its key across dialog reopening and same-tab reload. Customer details in that pending request remain in session storage until resolved or the tab is closed. With session storage disabled, in-memory retries remain available while the dialog stays open. Anonymous physical sales stay in sales reports but enter the CRM only when both name and recognizable phone are supplied; no marketing consent is inferred.

See the [workflow and rules](../05-delivery/shop-sales-plan.md) and [manual acceptance cases](../05-delivery/manual-pilot-testing.md#record-a-physical-shop-sale).

## Network fees and historical withdrawal charges

New online checkout totals contain merchandise plus delivery only. Mobile Money network fees are paid separately in the operator’s payment flow; KamerBiz neither estimates nor collects them. Checkout, payment instructions and receipts use that distinction. Public payment-method reads return `withdrawalFee: 0`; the legacy method field remains accepted for API compatibility but is excluded from new order quotes. The vendor form no longer offers the fee setting and saves zero.

The server checks `expectedTotal` against merchandise plus delivery (`409 TOTAL_CHANGED` on mismatch) and snapshots the selected recipient/method. New orders snapshot zero withdrawal fee. Previously persisted order totals and nonzero withdrawal-fee snapshots remain unchanged and appear on their receipts as a vendor withdrawal fee. Existing financial and commission history is not recalculated.

Public payment submission requires a nonempty screenshot upload (`JPG`, `PNG` or `WebP`, up to 5 MB). It accepts `paymentMethodId` and `evidence` only; the customer types no transaction reference, because the screenshot shows it. The controller and the service both enforce the screenshot, and the service retains image validation, private storage and vendor verification. Submissions recorded before this change keep their stored reference and remain reviewable.

Payment cards display the verified Cameroon dial codes: MTN `*126#` ([operator guide](https://mtn.cm/fr/helppersonal/momo-account/)) and Orange `#150#` ([operator guide](https://www.orange.cm/fr/om-gestion-de-compte/transfert-d-argent.html)). These open the operator’s menu; the application does not initiate a transfer or request a PIN.

## Guest back-in-stock alerts

Visible sold-out products remain accessible by direct URL. In Products, the product name opens that public page. The store catalogue still returns in-stock products only. The public product response adds `stockAlertsAvailable`, controlled by `APP_NOTIFICATIONS_EMAIL_ENABLED`.

| Request                                                               | Purpose                                                                                       |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `GET /api/v1/public/stores/{slug}/products/{productId}`               | Read visible product details, including zero stock.                                           |
| `POST /api/v1/public/stores/{slug}/products/{productId}/stock-alerts` | Request one email alert with `email`, `language` (`en` or `fr`) and explicit `consent: true`. |
| `GET /api/v1/public/stock-alerts/{token}`                             | Read pending/active/sent/cancelled/expired state without the email address.                   |
| `POST /api/v1/public/stock-alerts/{token}/confirm`                    | Explicitly activate an unexpired confirmation.                                                |
| `POST /api/v1/public/stock-alerts/{token}/unsubscribe`                | Explicitly cancel using a confirmation or unsubscribe token.                                  |

Subscription requests return generic 202 responses for accepted, duplicate and limited requests. Invalid inputs return 400, unavailable products 404, in-stock subscription requests 409, and disabled delivery 503. Confirmation links expire after 24 hours; cancelled/closed confirmations return 410. Opening links never changes consent. Responses use `no-store`; management responses also set `Referrer-Policy: no-referrer`.

Confirmation requests are limited to one per address per 15 minutes, three per address per 24 hours and 100 globally per hour. Active subscriptions expire after 90 days. A worker sends once after stock becomes positive, with up to eight exponentially delayed attempts. It rechecks product and owner visibility and serializes sends and cancellations on the subscription row. SMTP acknowledgement loss can cause duplicates. Every issued unsubscribe link remains valid, including after an uncertain attempt or renewed request. No stock is reserved. Failed confirmation delivery requires a fresh request after the cooldown. See [retention and privacy](../05-delivery/back-in-stock-plan.md).

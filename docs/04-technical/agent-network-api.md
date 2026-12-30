# Using the agent network

## Agents

Choose **Register as a sales agent** and use a separate account from your business workspace. Set a payout number in Cameroon mobile format, for example `+2376XXXXXXXX`, and enter the name registered on that Mobile Money account. This registers an independent agent profile. Existing accounts with both roles retain their historical records and agent functions.

Your agent code is displayed on Products to promote and Payout profile. Share it for purchases recorded by a shop owner or manager. Eligible physical sales snapshot the current enabled terms at confirmation and enter the same commission ledger, without recording referral clicks. Keep using product referral links for online purchases.

Search the marketplace by product or business name or choose a category. Review the displayed unit price, commission kind, value and vendor conditions. Generate a link for the selected product. Copy that link into WhatsApp, Facebook, TikTok or another channel. Use the link the platform returns to preserve the referral. Opening the public link sends a buyer to the product in the vendor's store.

A referral click by itself creates no earnings. On an attributed checkout, the line appears as pending. Payment verification and completed fulfilment make it payable. Each payout names the business, transfer method, external reference, payment date and covered commission IDs. Compare the receipt with the money you received. Open a dispute from an affected commission and give a reason if they differ. Changing your payout details affects the name and number shown for future payments. On a payable commission, **Contact business about payment** displays the vendor’s configured public number for copying or calling when available.

## Vendors

Open **Products → Set agent commission**, or choose a product under **Agent commissions → Promotion settings**. A fixed value is XAF per qualifying unit. A percentage uses the net merchandise subtotal. Supply any conditions the agent needs before promoting the product. Disable promotion to stop future referrals. Existing eligible clicks retain their recorded terms for 30 days.

Review balances by agent under **Agent commissions**. Each agent’s row shows pending, payable, paid and disputed amounts and opens the filtered ledger. **Record a batch payout** loads up to 100 payable entries for that agent. It uses the existing exact-amount and duplicate-settlement safeguards. After you verify payment and complete delivery or pickup, eligible earnings become payable. Pay the agent outside KamerBiz, then record the amount, method, date, actual transfer reference and the commissions settled. Verify the displayed payout contact with the recipient before sending money. The receipt view preserves the amount actually recorded even after a refund. Record merchandise refunds and returned quantities against the affected order line. Record delivery-only refunds separately.

Use **Report a discrepancy** on a commission to open a dispute with a reason, including after payment or reversal. Disputed commissions cannot be selected for another payout. An administrator reviews the history and records the resolution. Opening a dispute preserves the historical external transfer record.

## Administrators

Inspect the disputed commission and its order, refunds and payout allocations. Reconcile any transfer difference directly with the parties. An administrator resolves the entry with a reason. The ledger calculates the resulting state from its existing financial records.

## HTTP contract

All paths below are relative to `/api/v1`. Authenticated routes require a bearer access token. Vendor finance routes require the shop owner. Agent list queries are scoped to the current agent. List pagination starts at `page=0` with 50 rows per page.

| Method and path                                         | Request or response                                                                                                           |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| GET /agent/profile                                      | Returns enrolled, payoutPhone, payoutName, canEnroll and stable salesCode.                                                    |
| PUT /agent/profile                                      | Send payoutPhone and payoutName to register or update.                                                                        |
| GET /agent/offers                                       | Optional q, category and page. Returns product information, current terms and vendor name.                                    |
| POST /agent/links/{productId}                           | Returns a reusable relative url.                                                                                              |
| GET /public/referrals/{token}                           | Returns 303 to the product and sets the browser cookie on a valid visit.                                                      |
| GET /businesses/{business}/products/{product}/promotion | Returns enabled, kind, value and conditions.                                                                                  |
| PUT /businesses/{business}/products/{product}/promotion | Send enabled, kind (FIXED or PERCENT), value and conditions.                                                                  |
| GET /agent/metrics                                      | Returns lifetime clicks, measuredClicks, convertedClicks, attributedOrders, pending, payable and historical paid totals.      |
| GET /agent/performance                                  | Per-product click, attributed order, completed order and earning totals ranked by completed orders.                           |
| GET /businesses/{business}/agent-performance            | Per-agent click, order and earning totals for this vendor.                                                                    |
| GET /agent/commissions/{id}/events                      | The signed-in agent's commission history, newest first.                                                                       |
| GET /businesses/{business}/commissions/{id}/events      | The vendor's commission history, newest first.                                                                                |
| GET /agent/commissions                                  | Returns item-level amounts and statuses across the agent's businesses.                                                        |
| GET /businesses/{business}/commissions                  | Returns item-level obligations and agent payout contact for the selected business.                                            |
| GET /agent/payouts                                      | Returns the agent's historical payout receipts.                                                                               |
| GET /businesses/{business}/payouts                      | Returns receipts for the selected business.                                                                                   |
| POST /businesses/{business}/payouts                     | Send agentId, commissionIds (1–100 unique IDs), integer XAF amount, method, optional reference, paidOn and requestKey (UUID). |
| POST /agent/commissions/{id}/disputes                   | Send reason. Returns 204 on success.                                                                                          |
| POST /businesses/{business}/commissions/{id}/disputes   | Vendor owner opens a dispute with a reason.                                                                                   |
| GET /admin/commissions/{id}/events                      | Administrator reads the dispute history; no resolution action.                                                                |

Each measured click receives a fresh random identifier. Converted clicks count distinct measured clicks followed by at least one completed, payment-verified order. Divide convertedClicks by measuredClicks when the denominator is positive. Repeat orders from one click count once. Historical conversions count completed sales even if a later refund is recorded. The verifiedMerchandise field in performance reports sums verified attributed merchandise after line refunds.

Payout methods are MTN_MOMO, ORANGE_MONEY, BANK and CASH. Payment dates use YYYY-MM-DD in the Africa/Douala business calendar. Retry a timed-out payout with the same request key and identical data. An already recorded or ineligible settlement returns 409. Financial and referral writes participate in the same PostgreSQL transaction as their audit events or the originating checkout, fulfilment or refund.

[Attribution and settlement rules](../06-decisions/ADR-0005-agent-attribution-and-settlement.md)

## Settlement dates and receipt responses

The owner’s **Agent commissions → Payment schedule** supports `ON_REQUEST`, `DAILY`, `WEEKLY` (ISO weekday 1–7) and `MONTHLY` (day 1–31, clamped to the last day of shorter months). Existing shops default to on request. Dates use Africa/Douala. Today’s payable entries become overdue on the next local day. Choosing a schedule gives current undated payable entries the next date from today; assigned dates never move. Pending commissions are dated when they first qualify. Disputes and reversals are not included in collectible overdue totals.

`agent_commission.payable_at` and `due_on` preserve qualification and promised payment dates. Commission responses include `dueOn` and `overdue`. Vendor balances include an exact decimal-string `overdue` amount and earliest payable `dueOn`. Batch selection starts with the earliest deadlines. Partial balance payouts select whole commission entries; a commission still belongs to one external payout.

| Method and path                                                | Contract                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /businesses/{business}/settlement`                        | Owner reads mode, weekday, monthday, revision and nextPaymentOn.                                                                                                                                                           |
| `PUT /businesses/{business}/settlement`                        | Owner sends mode, weekday, monthday and expectedRevision. Stale edits return 409. Changes are audited.                                                                                                                     |
| `GET /agent/settlements?page=0`                                | Agent sees own payable/overdue amounts and earliest due dates grouped by business, 50 rows per page.                                                                                                                       |
| `POST /agent/payouts/{payout}/response`                        | Payee sends requestKey, expectedRevision, decision (`CONFIRMED` or `DISPUTED`) and reason. Disputes require a reason; confirmation requires an empty reason. Matching retries return 204; conflicting requests return 409. |
| `GET /agent/payouts/{payout}/responses?page=0`                 | Payee reads response history, newest revision first, 50 rows.                                                                                                                                                              |
| `GET /businesses/{business}/payouts/{payout}/responses?page=0` | Owner reads that shop’s receipt response history.                                                                                                                                                                          |

Payout responses include `receiptStatus` (`RECORDED`, `CONFIRMED`, `DISPUTED`), `receiptReason`, `receiptAt` and `receiptRevision`. Existing transfer fields and allocated amounts stay intact. Vendor payout queries accept an optional `focus` payout UUID. Only the payee can respond; an owner cannot confirm on the agent's behalf. A response locks the receipt and uses its revision plus a per-receipt request key to prevent duplicate/conflicting writes. Discrepancies lock allocated commissions in stable order and create financial dispute events with their actual prior status. Both response and notification are transactional.

An agent may report a problem after confirmation or later confirm receiving the transfer. Confirmation never resolves a commission dispute; vendor and agent must separately agree to close the dispute. Owner notifications link to `/workspace/commissions?business={id}&ledger=payouts&focus={payout}` and are rechecked against current ownership. In-app indicators and manually refreshed balances are available; automatic transfers are not implemented. Grouped in-app scheduled reminders are described below.

See the [settlement rules](../05-delivery/commission-settlement-plan.md) and [guided cases](../05-delivery/manual-pilot-testing.md#agent-commissions-and-payouts-owner).

## Personal storefront

An enrolled agent opens **My storefront**, creates a draft, adds and orders eligible products, optionally uploads a photo and publishes. The shared `/agents/{slug}` page identifies the actual seller on every product. Selection follows the existing referral endpoint before opening that shop's checkout. Browsing alone does not attribute a purchase. There is no combined checkout across sellers.

| Method and path                                     | Contract                                                                                                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /agent/storefront`                             | Current agent's profile, saved ordered products and revision; an absent draft returns exists=false, revision=0 and a suggested slug.                                                             |
| `PUT /agent/storefront`                             | name (1–120 characters), unique stable slug (3–60 lowercase letters/digits/internal hyphens), optional introduction (500), expectedRevision. Creates draft or edits details; slug cannot change. |
| `PUT /agent/storefront/products`                    | productIds (0–100 unique UUIDs, in display order), expectedRevision. New selections must be eligible; existing unavailable selections can be retained/reordered/removed.                         |
| `PATCH /agent/storefront/visibility`                | published and expectedRevision. First publication or republishing needs an available selected product. A published collection may later become temporarily empty.                                |
| `PUT /agent/storefront/photo?expectedRevision=N`    | Multipart file, JPEG/PNG/WebP, at most 5 MB and 16 million decoded pixels. Server saves a metadata-free PNG bounded to 512 pixels, at most 2 MB.                                                 |
| `DELETE /agent/storefront/photo?expectedRevision=N` | Removes own photo and increments revision.                                                                                                                                                       |
| `GET /agent/storefront/photo`                       | Authenticated current-agent preview, PNG, no-store.                                                                                                                                              |
| `GET /public/agents/{slug}?q=&page=0`               | Published active-agent profile and available selections, 24 products/page with hasNext. Search length at most 160. Price is an exact decimal string. No commission or payout data.               |
| `GET /public/agents/{slug}/photo`                   | PNG only when storefront is published and agent is active; no-store.                                                                                                                             |

Writes serialize per agent and require the current revision (0 for creation); stale requests and slug conflicts return 409. Invalid selections return 400 or 404 and leave the collection intact. Unpublished, missing or suspended-agent public resources return 404. Public queries hide disabled promotions, invalid fixed commissions, out-of-stock, archived/moderated products, agent-associated shops and unavailable seller owners. Referral visits recheck eligibility; earlier qualifying attribution follows the existing snapshot rules.

V814 stores the bounded profile image in PostgreSQL with the storefront, so normal database backup includes it. Product selections reference that agent's existing reusable referral link with a composite foreign key. No public API accepts an authoritative agent identity from checkout input. See [guided cases AS01–AS20](../05-delivery/manual-pilot-testing.md#personal-agent-storefront).

## Verified-shop eligibility

When the operator enables `APP_VERIFICATION_REQUIRE_APPROVED_FOR_PROMOTION`, offers, new referral links/visits and public curated selections additionally require a live approved owner/shop verification and active current owner membership. Test approvals never qualify. Prior attribution snapshots retain their existing rules. Owners prepare their shop first and submit through Business profile. See [verification setup](../05-delivery/google-and-verification-setup.md).

## Agent sharing kit and account attention

Authenticated enrolled agents can request `GET /api/v1/agent/products/{id}/sharing-kit?language=en|fr`. It returns `details`, `imageBase64` (PNG) and `photoIncluded` from one server-controlled product snapshot. `details` contains product/seller names, a decimal-string price, caption, absolute referral URL and Africa/Douala checked date. Separate `/sharing` and `/share-card` endpoints supply metadata and binary PNG. Responses use `Cache-Control: no-store`. Eligibility follows existing referral-link rules. Generating materials creates no click or commission. Saved materials can become outdated; checkout rechecks availability and price. Managed covers use bounded, timed S3 reads and validated image dimensions; external or unavailable images fall back to an initial. Two concurrent renders per API instance are allowed; busy requests return 429.

`GET|PUT /api/v1/account/attention-preferences` manages the current user's `paymentReminders`, `weeklySummaries` and revision. PUT supplies both booleans and `expectedRevision`; stale updates return 409. Owners alone can read `GET /api/v1/businesses/{id}/weekly-summary?week=YYYY-MM-DD`, where week is a completed Monday-start week. Default is the last complete week, with preceding-week financial comparison and separate current attention. Manager reporting grants do not include this financial summary.

The attention worker checks every 15 minutes after 08:00 Africa/Douala. It groups due-tomorrow, due-today and overdue collectible commissions per recipient/shop. Continuing overdue reminders repeat weekly; new upcoming balances can trigger an earlier update. Reminders are limited to one per recipient/shop/day and weekly summaries to one per completed week. A database advisory lock and unique notice key make retries/multiple instances safe; notice and notification commit together. Batches cover at most 100 reminder groups and 100 weekly groups per tick, with remaining eligible groups picked up later. Active recipients and current permissions are checked. New kinds `COMMISSION_REMINDER` and `WEEKLY_SUMMARY` stay in-app even when generic email delivery is enabled. Resolved or no-longer-authorized financial details are not exposed by old notices.

Operator settings: `APP_ATTENTION_ENABLED` defaults true. Spring relaxed binding supports `APP_ATTENTION_DELAY_MS` (900000), `APP_ATTENTION_INITIAL_DELAY_MS` (60000) and `APP_ATTENTION_START_HOUR` (8; 0–23). Product referral origins use the canonical `WEB_ORIGIN`; configure its public HTTPS origin in production. Rendering requires the DejaVu fonts installed in the API image. The isolated regression runner uses a shorter schedule and synthetic records only.

## Application email delivery

The optional API SMTP sender is controlled by `APP_NOTIFICATIONS_EMAIL_ENABLED` and the SMTP settings in the [email setup guide](../05-delivery/email-setup.md). Notification delivery records acceptance, bounded retries, next-attempt time and a safe failure category. Current account activity/email verification and the seven-day window gate both automatic sends and administrator retries. SMTP acceptance and in-app read state are independent; acceptance does not establish recipient delivery.

`GET /api/v1/admin/email-delivery?status=ATTENTION|ALL|QUEUED|RETRYING|FAILED|SENT|UNAVAILABLE&page=0` is platform-administrator only. It returns the enabled flag, queue counts, up to 50 masked entries and `hasNext`. Entry metadata includes message kind, safe failure category, last activity and any scheduled retry. It exposes no notification reference/body, evidence, invitation/reset token or raw SMTP response. Account notifications of kind `COMMISSION_REMINDER` and `WEEKLY_SUMMARY` are excluded.

`POST /api/v1/admin/email-delivery/{notificationId}/retry` atomically requeues only an eligible unsent alert that exhausted eight attempts and audits `EMAIL_RETRY`. A stale, duplicate, disabled, expired, already accepted or in-app-only request returns 409. The worker retains `FOR UPDATE SKIP LOCKED` and exponential backoff. SMTP acknowledgement loss can still produce duplicates; this is an at-least-once send attempt policy.

Team invitation creation marks delivery pending only when email is enabled. A post-commit listener in a new transaction skips revoked/expired invitations and records acceptance or safe failure. Its raw bearer token is never persisted for automatic resend. Owners receive `emailStatus` with pending invitations and can renew or share the freshly created link after failure. Keycloak verification/recovery SMTP remains a separate identity-server concern.

## Private payout evidence

| Method and path                                                | Access and behavior                                                                                                                                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/businesses/{business}/payouts/{payout}/evidence` | Active shop owner; multipart `evidence`, JPEG/PNG/WebP up to 2,097,152 bytes. Validates image content and decoded dimensions. Returns 204; identical-byte retries are idempotent, different evidence after attachment returns 409. |
| `GET /api/v1/businesses/{business}/payouts/{payout}/evidence`  | Active paying shop owner; returns the image only for a payout belonging to that business.                                                                                                                                          |
| `GET /api/v1/agent/payouts/{payout}/evidence`                  | Receiving agent only; another agent cannot retrieve the image.                                                                                                                                                                     |

Reads return the stored image content type, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. There is no public proof URL. Proof attachment records evidence of an external transfer; it does not initiate or independently verify payment. Receipt confirmation/dispute remains a separate agent action.

Browser previews check raster signatures and decode into a canvas; uploaded files never become preview document URLs. Saving waits for decoding. The original file is still independently validated by the server. See UX26–UX28 for guided acceptance.

## Promotion dashboard and traffic

`GET /api/v1/agent/offer-categories` returns the nonempty categories of all offers
eligible for the signed-in agent. Case and surrounding whitespace are normalized
for grouping and filtering; the response preserves one display label per group.
`GET /api/v1/agent/offers` also returns `attributionDays` (30 for the pilot).

`GET /api/v1/agent/performance` retains its existing metric fields and additionally
returns `category`, `businessName`, `storeSlug`, `referralUrl`, `available`,
`kind`, `value`, `conditions`, `attributionDays`, `recentClicks`, `previousClicks`
and `trafficComparisonReady`. Entries are scoped to the authenticated agent's
saved referral links, including unclicked and currently unavailable products.
Vendor performance responses keep their existing shape. Pagination remains 50
entries, ranked by completed orders, attributed orders and product ID.

Migration V820 starts daily measurement for existing referral links and creates
`referral_daily_traffic`. A valid referral visit increments its lifetime,
measured and daily counters in the same transaction as attribution. Daily
upserts serialize increments for each token/date. The two comparison periods
are `[today-7,today)` and `[today-14,today-7)` using Africa/Douala dates. Comparison
is enabled only when measurement began before the first comparison date;
clients must check `trafficComparisonReady`. No historical traffic is backfilled.

The agent performance endpoint accepts `q`, `category`, `vendor` (store slug),
`availability` (`ALL`, `AVAILABLE`, `UNAVAILABLE`) and `sort` (`orders`, `clicks`,
`earnings`, `name`) in addition to `page`. Defaults preserve the original order.
`earnings` sorts by payable plus recorded paid commissions, excluding pending
amounts. All filters apply before the 50-row page limit; sort values are
allowlisted. Product ID breaks ranking ties.

`GET /api/v1/agent/promotion-filters` returns `{categories, vendors}` from the
signed-in agent's saved links, including unavailable products. Each vendor has
`slug` and `name` fields. This differs from offer categories, which describe
currently eligible discovery products across vendors.

`GET /api/v1/agent/performance/{product}/traffic` returns the last 14 complete
Cameroon calendar dates as `{day, clicks}`. Missing measured days return zero;
days on or before the measurement-start date return null because they do not
have complete coverage. Requesting another agent's unsaved product returns 404.
The browser requests this series only when a promotion's details are expanded.
No additional schema change is needed beyond V820.

## Dispute agreement

Use `/agent/commissions/{id}/resolutions` or `/businesses/{business}/commissions/{id}/resolutions`. Only the affected agent or a current owner of that business has access. `GET` returns up to 50 proposals with their status, proposed side, reason, amount, resulting commission status, response reason and stale flag. `POST` accepts a nonblank `reason` (up to 500 characters) and returns 204. One current proposal may await a response per commission.

`PUT {resolutions-path}/{proposalId}` accepts `decision` (`ACCEPTED`, `DECLINED` or `WITHDRAWN`) and an optional `reason`. A decline requires a reason. Only the opposite party may accept or decline; the proposing party may withdraw. An acceptance rechecks the locked order and commission snapshot, records both the agreement and commission event, and restores the state supported by the existing order and payout ledger. It never changes a recorded payout or creates a new payment. A stale, duplicate or already answered decision returns 409. A changed commission requires a fresh proposal. Declines leave the dispute open. Notifications go to the relevant party; existing commission updates announce acceptance. The removed admin resolution endpoint returns 404.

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

| Method and path                                         | Request or response                                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET /agent/profile                                      | Returns enrolled, payoutPhone, payoutName, canEnroll and stable salesCode.                                               |
| PUT /agent/profile                                      | Send payoutPhone and payoutName to register or update.                                                                   |
| GET /agent/offers                                       | Optional q, category and page. Returns product information, current terms and vendor name.                               |
| POST /agent/links/{productId}                           | Returns a reusable relative url.                                                                                         |
| GET /public/referrals/{token}                           | Returns 303 to the product and sets the browser cookie on a valid visit.                                                 |
| GET /businesses/{business}/products/{product}/promotion | Returns enabled, kind, value and conditions.                                                                             |
| PUT /businesses/{business}/products/{product}/promotion | Send enabled, kind (FIXED or PERCENT), value and conditions.                                                             |
| GET /agent/metrics                                      | Returns lifetime clicks, measuredClicks, convertedClicks, attributedOrders, pending, payable and historical paid totals. |
| GET /agent/performance                                  | Per-product click, attributed order, completed order and earning totals ranked by completed orders.                      |
| GET /businesses/{business}/agent-performance            | Per-agent click, order and earning totals for this vendor.                                                               |
| GET /agent/commissions/{id}/events                      | The signed-in agent's commission history, newest first.                                                                  |
| GET /businesses/{business}/commissions/{id}/events      | The vendor's commission history, newest first.                                                                           |
| GET /agent/commissions                                  | Returns item-level amounts and statuses across the agent's businesses.                                                   |
| GET /businesses/{business}/commissions                  | Returns item-level obligations and agent payout contact for the selected business.                                       |
| GET /agent/payouts                                      | Returns the agent's historical payout receipts.                                                                          |
| GET /businesses/{business}/payouts                      | Returns receipts for the selected business.                                                                              |
| POST /businesses/{business}/payouts                     | Send agentId, commissionIds (1–100 unique IDs), integer XAF amount, method, reference, paidOn and requestKey (UUID).     |
| POST /agent/commissions/{id}/disputes                   | Send reason. Returns 204 on success.                                                                                     |
| POST /businesses/{business}/commissions/{id}/disputes   | Vendor owner opens a dispute with a reason.                                                                              |
| GET /admin/commissions/{id}/events                      | Administrator reads the dispute reason and prior events before resolving.                                                |
| PUT /admin/commissions/{id}/resolution                  | Send reason. Returns 204 on success. Requires the persisted PLATFORM_ADMIN role.                                         |

Each measured click receives a fresh random identifier. Converted clicks count distinct measured clicks followed by at least one completed, payment-verified order. Divide convertedClicks by measuredClicks when the denominator is positive. Repeat orders from one click count once. Historical conversions count completed sales even if a later refund is recorded. The verifiedMerchandise field in performance reports sums verified attributed merchandise after line refunds.

Payout methods are MTN_MOMO, ORANGE_MONEY, BANK and CASH. Payment dates use YYYY-MM-DD in the Africa/Douala business calendar. Retry a timed-out payout with the same request key and identical data. An already recorded or ineligible settlement returns 409. Financial and referral writes participate in the same PostgreSQL transaction as their audit events or the originating checkout, fulfilment or refund.

[Attribution and settlement rules](../06-decisions/ADR-0005-agent-attribution-and-settlement.md)

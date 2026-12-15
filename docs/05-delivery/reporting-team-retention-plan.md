# Reporting, team access and customer retention

Audited on 15 December 2026 against the pilot branch. This document records implemented behavior and proposed work. The proposed features below require implementation and acceptance testing.

## Current implementation

| Area                | Implemented                                                                                     | Gap                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Sales reports       | Day, week, month and all-time summaries with an optional historical date, in Africa/Douala time | Sales report download                                                 |
| Team authorization  | Per-business OWNER, MANAGER and STAFF memberships checked by the API                            | Owner-facing invitations, role changes and removal                    |
| Customers           | Guest name, phone and delivery information attached to orders                                   | Customer directory, identity reconciliation and marketing preferences |
| Retention analytics | Sales, product performance, agent attribution, refunds and commissions                          | Returning-customer metrics and follow-up workflows                    |

The generic roadmap describes product stages. The delivery readiness checklist and implementation code record the current pilot state.

## Sales downloads

Add **Download CSV** beside the sales period and date controls. An owner should be able to choose a day, calendar week or calendar month and download the same report shown on screen. CSV opens in common spreadsheet applications.

The export should include business name, currency, period start and exclusive end, time zone, generation time, order counts, verified gross revenue, recorded refunds, net verified revenue, average order value and product totals. Label inventory as a current snapshot because historical inventory snapshots are not implemented.

Reuse the existing report query and authorization. Export all report results, including matching orders when a detailed export is requested, rather than only the current table page. Keep summary export and order detail export as clearly named options. Exclude phone numbers and delivery addresses from the default financial export.

The current sales basis is the order creation date. A refund recorded later adjusts that original order's period. A regenerated historic report can therefore change. Show this basis in the export and interface. A future cash movement report would instead use actual verification and refund event dates and requires its own definition.

For detailed rows, include order reference, order date, payment and fulfilment state, total, refunds and net. Treat customer-entered text as text when exported so spreadsheet formulas cannot execute. Use consistent decimal formatting, valid CSV escaping, UTF-8 and a predictable filename. For large exports, process bounded batches with a stable snapshot or cutoff and a stable sort. Define a measured threshold before introducing background generation.

Default export access should be owner-only, with a separately granted reporting permission for managers.

Acceptance checks include empty periods, historic periods, Monday-to-Sunday weeks, month/year boundaries, later refunds, exact decimal totals, matching data beyond page one, cross-business denial, permission revocation and CSV escaping.

## Sharing a business dashboard

The implemented permissions are broader than a proposed restricted shop-manager role.

| Action                                                            | Owner today | Manager today | Staff today |
| ----------------------------------------------------------------- | ----------- | ------------- | ----------- |
| View orders, products, payment history and evidence               | Yes         | Yes           | Yes         |
| Accept/reject orders and update fulfilment                        | Yes         | Yes           | Yes         |
| Change products and stock                                         | Yes         | Yes           | No          |
| Edit business profile, delivery fee and payment instructions      | Yes         | Yes           | No          |
| Verify/reject payments and record refunds                         | Yes         | Yes           | No          |
| Configure promotion terms, view agent balances and record payouts | Yes         | Yes           | No          |
| View sales summary                                                | Yes         | Yes           | Yes         |
| Invite or remove members through the application                  | Unavailable | Unavailable   | Unavailable |

Each team member should use their own login. Business roles belong in KamerBiz business memberships. Platform administrator access is separate.

Add an owner-facing **Team** page with these workflows.

1. Invite a verified email address as Manager or Staff. Show the permitted actions before creating the invitation.
2. Create an expiring, single-use invitation token, store its hash and allow the owner to revoke it. Show a pending invitation immediately. Email delivery should use the configured sender. A copyable link is a useful pilot fallback.
3. Accept only while authenticated as the invited email address with verified email ownership. For an existing account, sign in. A new team member should join the business without being forced to create another business or become an agent.
4. Let the owner change a role or remove a member. Recheck membership on subsequent API requests, including existing sessions, downloads and notification destinations.
5. Record who invited, accepted, changed or removed access. Keep business records when membership is removed. Prevent concurrent changes from removing the final owner or allowing self-escalation.

For the first team-management release, add simple permission choices for financial actions. Recommend owner-only control of payment recipient numbers, agent commission terms, payout recording, report exports and team administration. Give managers daily order/product duties and payment verification, with optional permission to record refunds. Staff should handle orders and fulfilment. Apply changes to existing memberships explicitly and disclose the revised defaults to owners.

All permissions must be enforced in the API and reflected in the interface. Separate browser sessions and direct API requests must be tested for every role, including a revoked member. This follows the OWASP authorization guidance to validate access on each request. [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

## A simple customer workspace

Start with a **Customers** page scoped to the business. Derive order history from the existing guest checkout so the directory can also cover earlier orders.

Normalize phone formats consistently and use names as supporting information. A guest phone number is a matching hint, not verified ownership. Support corrections and keep shared or ambiguous numbers from silently combining unrelated people. Never merge customers across businesses.

Show name, contact details, last completed order, completed order count, net completed-order spend and previous products. Preserve refund and cancellation effects. Track explicit marketing preferences separately from operational order messages, with channel, source, timestamp and opt-out state. An existing order should not automatically enroll the customer in marketing.

Use clear lists such as **First purchase**, **Returning customers** and **Due for a follow-up**. A follow-up suggestion should explain why it appears and let the owner dismiss it. Use a configurable interval suited to the product and business. Do not label a customer lost based on a universal interval.

## Actions an owner can complete without marketing expertise

Offer one suggested action at a time.

| Example                                                 | Simple action                                         | Evidence of outcome                                      |
| ------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| First completed purchase                                | Review a short thank-you draft                        | Follow-up recorded and subsequent completed order        |
| Replenishable product bought earlier                    | Review a replenishment reminder with the product link | Customer returns through the link and completes an order |
| Repeated product request while unavailable              | Record interest and offer a back-in-stock follow-up   | Restock, approved follow-up and resulting purchase       |
| A repeat buyer has been absent beyond a chosen interval | Review a personal check-in                            | Follow-up recorded and later order                       |

Start with owner-approved message drafts and individual contact actions. A click that opens WhatsApp proves that a draft was opened. It does not prove delivery or that the customer read it. Automated sending requires a separately implemented provider integration and delivery status handling. Respect marketing preferences, opt-outs, deduplication and contact frequency limits.

Show useful outcomes in plain language, such as returning buyers, second purchases and completed-order revenue associated with a follow-up. State the date range and denominator for every rate. A subsequent purchase after a message is an observed association. Causal improvement requires a comparison, such as an eligible holdout group.

For an initial monthly returning-buyer measure, count buyers with a qualifying completed purchase in the month who also have a qualifying earlier purchase, divided by all buyers with a qualifying purchase in the month. Define the treatment of fully refunded orders before release. Show small sample sizes and identity matching limits.

Shopify's reporting reference also distinguishes returning customer rate from cohort retention. KamerBiz should expose the plain-language measure and its definition. [Shopify analytics fields](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/analytics-fields)

## Retaining businesses that use KamerBiz

Support shop owners with a first-sale checklist, a useful weekly summary and a small list of tasks such as payments awaiting review or products needing restock. Measure activation through a configured store, published products and the first completed order. Measure sustained value through active selling weeks and repeated use of order handling and reporting. Confirm with pilot interviews whether reminders save time.

## Recommended delivery sequence

1. Sales CSV export with documented period and refund behavior.
2. Team invitations, owner controls and an explicit permission matrix.
3. Customer directory, historical identity matching and marketing preferences.
4. Plain-language returning-buyer measures and owner-approved follow-up drafts.
5. Optional offers or simple loyalty benefits after pilot feedback shows demand and the tracking supports them.

Each feature should update user instructions, API documentation and acceptance cases in the same change. Existing automated test results cover the current implementation. They do not establish acceptance of these proposed features.

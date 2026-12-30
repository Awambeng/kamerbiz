# ADR 0005 — Agent attribution and direct settlement

Accepted for the controlled pilot on 8 December 2026.

## Attribution

An agent chooses a participating product and shares a reusable, randomly generated 256-bit link. A valid click writes one attribution for the product and browser. Another valid click for the same product replaces it. The most recent valid click starts a fresh 30-day window. Direct visits preserve that window for repeat purchases. A buyer can hold separate attributions for different products and vendors. Each checkout still belongs to one vendor.

The API issues a separate random browser bearer in a Secure, HttpOnly, SameSite=Lax first-party cookie restricted to the public API path. PostgreSQL stores its SHA-256 hash. The server validates issued bearers against live records and replaces unknown values on a valid visit. The opaque bearer contains no claims to sign. Deleting cookies, changing browsers or changing devices loses the association. The hourly scheduled cleanup removes expired attributions. The commission retains the referral link and timestamp required for the financial history. Device identifiers, IP addresses and customer details are absent from agent sales responses.

Pausing a promotion blocks new links and clicks. A prior valid click retains the terms in force at the click until expiry. An archived or moderated product cannot be ordered. Suspended agents and members of the selling business cannot earn on a new order. Checkout excludes a signed-in buyer matching the agent and guest contacts matching the normalized agent payout number. A guest using another telephone number cannot be reliably identified by these checks.

## Physical sale attribution

An enrolled agent also has a stable sales code. An owner or manager may enter it while recording a completed shop sale. The preview identifies the agent and earnings before confirmation. The server rechecks that the agent is active and not a shop member, rejects known self-purchases based on the supplied customer phone, and applies current enabled, valid product promotions. Nonparticipating lines earn nothing and a basket with no participating lines rejects the code. Missing customer identity prevents reliable self-purchase detection.

Physical sales snapshot terms at confirmation. They do not create browser attributions, referral clicks or click conversions. The shared ledger keeps the original terms and initial earnings, with a SHOP_SALE event identifying the source. Payout and refund rules below also apply. Online attribution retains the existing 30-day click policy.

## Calculation

The vendor chooses a whole-XAF fixed amount per unit or a percentage with up to two decimal places. The percentage basis is the charged merchandise subtotal after product discounts. The current checkout has no separate discount or tax fields. Delivery fees and separately collected taxes are excluded. The backend rounds once per line to the nearest whole franc, with half francs rounding up. Earnings are capped at the merchandise value rounded down to whole francs. A price decrease below a fixed commission removes that product from discovery until its terms fit the price again. Existing attributions still use their original terms and the merchandise-value cap.

For example, two baskets at 250 XAF each with a 12.50 percent commission earn 63 XAF. A fixed 70 XAF commission on three baskets earns 210 XAF. A return of one unit leaves 140 XAF in that example.

A paid, completed pickup or delivered order qualifies the item for settlement. Rejected payment evidence can be resubmitted while the reservation is open. Closing, rejecting or expiring the order reverses pending earnings. The historical line terms, basis, original amount and order references are immutable. State changes and refund adjustments append events in the same database transaction.

A partial merchandise refund reduces earnings in proportion to the cumulative refunded share of that line. A physical return reduces them in proportion to the cumulative units returned. The greater reduction applies when both are present, avoiding double-counting the same return. The backend calculates the retained share from the original earning and rounds once. Delivery-only refunds leave merchandise earnings intact. Each committed refund references a specific order line or delivery charge.

## Settlement and disputes

The vendor pays the agent separately and records one receipt for the exact sum of selected, positive payable commissions belonging to the same vendor and agent. Each commission may appear on just one receipt. The payment method, reference, payment date, recorder, allocated amounts and request key are persisted together. Replaying the same request returns its receipt. A changed replay is rejected. No minimum payout threshold applies. A receipt records a vendor assertion about an external transfer.

Refunding a settled sale preserves the receipt and original amount paid. A partial reduction after settlement opens a dispute. A complete reduction reverses the commission. The platform does not withdraw funds or issue a balancing payment. Vendor and agent reconcile any transfer difference directly. Either party may dispute an entry and propose closing it with a reason; the other party must accept. A proposer may withdraw, and a recipient may decline with a reason. Acceptance restores only the state supported by current order, refund and payout records. Changed commission events, amounts or eligible states invalidate a pending proposal. Resolving a dispute never issues another payment or changes a recorded payout. Platform administrators have no resolution action.

## Payment dates and payee acknowledgement

Owners can configure on-request, daily, weekly or monthly dates using the Cameroon calendar. Existing shops start on request. A commission receives its deadline when it becomes payable; choosing a schedule also dates current undated payables from today. Previously assigned dates stay immutable across policy changes, disputes and refunds. Monthly days that do not exist use the last day of that month. Overdue totals include positive, unpaid, undisputed payable entries whose due date is before today.

An external payout record and an agent's acknowledgement are separate facts. The receipt initially awaits confirmation. Only its payee can confirm the full recorded amount or report a problem. Responses are audited, versioned and idempotent; neither response changes the original transfer fields or creates another payout. A receipt problem opens disputes on its allocations. Later acknowledgement does not resolve those financial disputes automatically. Existing owner/agent audit visibility and administrative reconciliation continue to apply.

[Agent network API and operating guide](../04-technical/agent-network-api.md)

# Physical shop sales

## Scope and rules

Owners and managers can record a paid sale completed at the shop today. Staff and agents cannot record one. This records the merchant's confirmation of payment and handover; it does not verify an external Mobile Money transfer. Cash, MTN Mobile Money and Orange Money are supported. Mobile Money requires a transaction reference. Reusing a Mobile Money reference for another physical sale at the same shop and payment method is rejected. Online payment evidence remains in the existing payment-review queue.

The flow is **Orders → Record a sale → choose products → Review sale → confirm payment and handover → Record sale**. Search the shop catalogue and select quantities. Customer name, phone, note and agent code are optional. Prices come from the catalogue; there are no discounts, delivery charges, credit, backdating or split payments in this first release.

The server previews totals and agent earnings. Confirmation rechecks product availability, prices, agent eligibility and commission terms. Changed monetary terms require another review. A transaction and deterministic product locks prevent partial saves and overselling. A stable request key makes a retry return its original receipt, including after a lost response. A changed replay is rejected.

A valid agent code credits currently enabled, eligible product promotions only. The review identifies the agent, per-line earnings and any lines without commission. A code with no qualifying lines is rejected. Agents belonging to the selling shop, suspended agents and known self-purchases are excluded. The customer's optional phone is checked against the agent's payout phone. Without a customer identity, self-purchases cannot be reliably detected. Normal online referral attribution keeps its existing 30-day click rules. Physical sales snapshot terms at confirmation and do not count as referral clicks.

A shop sale is an existing order with a SHOP channel, verified payment and completed pickup. Its receipt preserves payment method, reference, recorder and retry key. Order, payment and fulfilment events are recorded. Its commissions enter the shared payable ledger. Sales reports include it, Orders identifies the channel and payment details, and existing line-level refunds and stock-only returns apply. Completed records cannot be edited or deleted. A correction uses a recorded refund/return and a replacement sale.

Anonymous sales remain in financial reports but do not create fictional customer profiles. A physical sale enters the customer directory only with a name and recognizable phone. Recording a contact does not grant marketing consent. Tracking shares use the existing read-only order status link.

## Delivered implementation

1. Source and receipt persistence, stable agent codes, transaction-safe preview/record endpoints and database tests.
2. Product picker, review and receipt interface, source labels and agent-code display.
3. Reporting, history, customer matching, refunds and recovery checks.
4. Guided manual cases PS01–PS20, seven browser journeys and completed local regression. See the [recorded results](pilot-readiness.md#18-december-2026-physical-sales-checkpoint). Owner manual acceptance remains pending.

## Acceptance

A physical sale reduces available stock exactly once and appears in Orders and sales reports. Optional attribution creates the expected payable commission and preserves its terms. Invalid or stale requests leave no sale, stock change or commission. Retries cannot create another sale. Concurrent sales and online reservations cannot sell the same final unit. Refunds and returns preserve the original receipt and adjust stock and commission through existing rules. Unauthorized shop or role access is denied. English, French, keyboard and phone layouts support the complete flow.

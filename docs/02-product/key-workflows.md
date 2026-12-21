# Key workflows

## 1. Business setup

1. Owner creates a business account.
2. Owner enters business details and configures a public store.
3. Owner adds contact, delivery and payment information.
4. Owner adds products, prices and stock.
5. Owner previews and publishes the store.

## 2. Enable a product for agent promotion

1. Vendor opens a product in the business dashboard.
2. Vendor enables the product for the KamerBiz agent network.
3. Vendor sets the commission amount or rate and any clear promotion conditions.
4. The product becomes discoverable to agents.
5. Vendor can pause or disable future promotion at any time.
6. Existing attributed orders and commission records remain intact.

A vendor does not approve individual agents before they can register or promote eligible products.

## 3. Agent joins and discovers products

1. Any person creates an agent account through self-service registration.
2. No vendor invitation, vendor approval or manual identity validation is required.
3. Agent opens the agent area and browses eligible products.
4. Agent can discover products from multiple businesses in one account.
5. Agent reviews the vendor's product information, price, commission and promotion conditions.
6. Agent generates or copies a unique product tracking link.
7. Agent shares the link and product information through social media, messaging apps or other channels.

## 4. Customer buys through an agent link

1. Customer opens the agent's reusable product link.
2. KamerBiz validates the opaque referral token on the server and records the valid referral for that browser/device.
3. The attribution remains valid for 30 days from the click. A later valid referral from another agent for the same product replaces the earlier one; a direct visit does not erase it.
4. Customer views the vendor's product page and can continue browsing the store.
5. Customer checks out as a guest. The checkout resolves valid attribution server-side and copies it onto the matching order item.
6. The order item stores the agent and a snapshot of the applicable commission terms.
7. KamerBiz reserves stock before showing the final amount and payment details.
8. Customer pays the vendor directly and submits the payment reference or receipt during checkout.
9. Vendor checks the actual payment account and confirms or rejects payment.
10. Vendor fulfils the order.
11. When the item meets commission eligibility rules, the commission becomes payable.

The same customer may return and buy the referred product again within the 30-day window without clicking the link again, using the same browser/device. The first release does not promise cross-device attribution. The customer experience remains a normal purchase and does not require an agent account.

## 5. Commission lifecycle

1. Referral is attributed to an order item.
2. Commission is recorded as pending while the order and payment are unresolved.
3. If the item is paid and successfully fulfilled, commission becomes payable.
4. If the item is cancelled, unpaid, rejected, refunded or returned, the commission is cancelled or reversed according to the recorded event.
5. Vendor pays the agent outside KamerBiz in the initial release.
6. Vendor records the payout amount, date and reference or note.
7. Agent sees the updated paid status and payout record.

Commission must be calculated per order item because a single order can contain products with different vendors, agents or commission terms.

## 6. Direct customer order and vendor-specific checkout

1. Customer discovers and opens a business store independently, without an agent referral.
2. Customer browses available products and uses Buy Now or the cart to check out as a guest.
3. Direct orders work even if the vendor has no agents or has not enabled any products for agent promotion.
4. The order is recorded as direct when no valid referral attribution exists for the purchased product.
5. In the first release, one order contains products from one vendor only. If a customer shops with several vendors, KamerBiz presents separate vendor-specific checkouts and creates a separate order for each vendor.
6. KamerBiz reserves available stock for 15 minutes before showing payment instructions. Cancelling or expiring an unpaid checkout returns the stock to the catalogue.
7. Customer pays the vendor directly during checkout. The vendor verifies the transfer before preparing the order.

## 7. Payment review

1. Customer follows the business's payment instructions.
2. Customer submits a transaction reference or screenshot in checkout. The private tracking link lets them resume if they leave.
3. Business checks its actual MoMo or Orange Money account.
4. Business confirms or rejects the payment.
5. Platform records who made the decision and when.

A screenshot is not proof that money arrived.

## 8. Order fulfilment

1. Verifying payment on a stock-reserved order moves the order into preparation.
2. Business prepares the items.
3. Business marks the order ready for pickup or dispatch.
4. Business records delivery progress.
5. Business marks the order delivered or completed.
6. Customer can view the latest status.

## 9. Separate lifecycle statuses

| Area       | Example statuses                                                         |
| ---------- | ------------------------------------------------------------------------ |
| Order      | New, accepted, processing, completed, cancelled                          |
| Payment    | Unpaid, evidence submitted, checking, paid, rejected, refunded           |
| Fulfilment | Not arranged, preparing, ready for pickup, dispatched, delivered, failed |
| Commission | Pending, payable, paid, reversed, disputed                               |

Online orders require verified payment before acceptance and preparation. Payment and fulfilment remain separate statuses. A physical shop sale records payment and completed handover together.

## 10. Record a paid physical shop sale

1. The owner or manager opens **Orders → Record a sale** and searches the shop's available products.
2. They add products and quantities, choose Cash, MTN MoMo or Orange Money, and supply a Mobile Money transaction reference when applicable. Customer contact and an agent code are optional.
3. **Review sale** shows current prices, total and any qualifying per-product commission, with the identified agent and promotion conditions.
4. The seller confirms that payment was received and the items were handed over, then records the sale. This is a merchant assertion; KamerBiz does not verify or transfer the external payment.
5. The server rechecks stock and reviewed terms and saves a completed order, stock reduction, original receipt, actor history and any payable commissions together. Changed terms or unavailable stock require another review. A lost response can be retried using the same request.
6. The saved order identifies the Shop sales channel and opens directly from confirmation. Its value appears in the existing sales reports. Identified customers enter the directory without granting marketing consent; anonymous purchases stay only in financial totals.
7. Refunds, stock-only returns and commission adjustments use the existing recorded workflows. Completed sales cannot be deleted or edited. See the [manual tests](../05-delivery/manual-pilot-testing.md#record-a-physical-shop-sale).

## 11. Commission payment dates and receipt confirmation

1. The owner opens **Agent commissions → Payment schedule** and chooses on request, daily, weekly or monthly. Existing shops start on request. Existing dated commissions keep their deadlines when settings change.
2. When an attributed sale qualifies, its payable commission receives a date under the saved schedule. Choosing a schedule also dates current undated payable commissions from today. Both sides see due dates and overdue balances in the Cameroon calendar.
3. The owner pays externally, then records the exact selected commissions through the existing direct or batch payout form. An overdue date does not prevent earlier payment. Partial balance payments select whole commission entries.
4. The agent expands the transfer in **My activity → Payout history**, confirms receiving the full recorded amount or reports a payout problem with a reason, and saves the response.
5. The owner receives a notification linked to the receipt. Both sides can inspect response history. Confirmation and transfer recording remain separate facts; original amounts, dates, references and allocations stay intact.
6. A reported problem opens commission disputes. A later receipt confirmation does not resolve financial disputes; an administrator reconciles those separately. Refunds continue through the existing rules. See [guided acceptance cases](../05-delivery/manual-pilot-testing.md#commission-settlement-and-receipt-confirmation).

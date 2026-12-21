# Reporting, team access and customer retention

## Sales reports

Owners and managers with the export grant can download **Summary CSV** and **Orders CSV** in Overview for a day, week, month or all time. All shop roles can see the dashboard summary. Dates use Africa/Douala and weeks start on Monday. The summary reports the shop, date range, order counts, verified sales, refunds and net sales in XAF. The detail file includes all matching orders. A later refund adjusts the original order period. See the [commerce API guide](../04-technical/vendor-commerce.md).

Owners and managers can also record paid physical purchases through **Orders → Record a sale**. These use the same inventory, reports and refund ledger. The Orders CSV identifies the sales channel. Identified shop customers appear in CRM; anonymous physical purchases remain only in financial totals. See [shop-sales rules](shop-sales-plan.md).

## Team access

| Action                                                     | Owner | Manager        | Staff |
| ---------------------------------------------------------- | ----- | -------------- | ----- |
| Record a paid physical shop sale                           | Yes   | Yes            | No    |
| View commerce records and handle orders                    | Yes   | Yes            | Yes   |
| Change products, stock, business profile and delivery fee  | Yes   | Yes            | No    |
| Verify or reject payment evidence                          | Yes   | Yes            | No    |
| Configure payment recipients, commission terms and payouts | Yes   | No             | No    |
| Record refunds                                             | Yes   | Separate grant | No    |
| Export sales files                                         | Yes   | Separate grant | No    |
| Team administration, customer preferences and follow-ups   | Yes   | No             | No    |

The pilot applies these defaults to existing and new memberships. Each teammate uses an individual login. Owners invite a verified email identity, choose Manager or Staff and set optional manager grants. A new invitation for the same email replaces the pending one. The owner can share the generated link directly. When application notification email is enabled, the API also attempts delivery through its configured sender. Invitations expire after seven days. Accepting requires the invited verified email and a non-agent account. Membership updates and removal take effect on subsequent API requests. The Team page protects owner accounts from demotion and removal. Access events record the actor and target.

## Customers and follow-ups

The owner’s **Customers** page includes historical orders and new checkouts. Within each shop, matching uses a normalized phone and name. Unrecognized numbers stay separate by order. A shared number with different names blocks marketing follow-ups. **Correct order contact** updates the selected order’s directory grouping while preserving checkout evidence.

First purchase and returning segments count completed, verified purchases with a positive balance after refunds. Customer details show purchase count, net spend, product history, last purchase and WhatsApp preference. To record consent or an opt-out, the owner enters how the customer confirmed it. Order messages and guest checkout do not enroll a customer in marketing.

The follow-up interval defaults to 30 days and can be set to 1–365 days per shop. An opted-in customer becomes due when their last qualifying purchase and last contact or dismissal are at least that old. The owner reviews the WhatsApp draft and can record sending it or dismiss the suggestion. Optional automatic sending is configured on the WhatsApp page after the operator completes [Meta setup](whatsapp-setup.md). Opening the draft alone records no contact. The same number shares a cooldown within each shop.

## Monthly outcomes

Choose a purchase month to see the number of distinct buyers with a qualifying purchase and the number with an earlier qualifying purchase. Two purchases within the selected month also qualify as a return. A second purchase counts exactly once per matched customer. Fully refunded purchases are excluded. Changes to refunds or identity corrections can update historical figures.

Revenue following a contact sums qualifying orders completed in the selected month that were placed within 30 days after an owner-recorded contact. A matching order counts once. This figure measures association. Marketing delivery, read receipts and causal uplift are unverified.

## Retaining businesses that use KamerBiz

The owner’s Overview includes **Your first sale**, a checklist calculated from current shop data. It checks a city and at least one phone or WhatsApp contact, an in-stock product that is neither archived nor moderated, an enabled Mobile Money recipient, and a completed order with verified payment and a positive balance after refunds. Each unfinished step opens its relevant page. Returning to Overview, reloading or selecting **Refresh checklist** checks the saved data again. A fully completed checklist collapses automatically and can be reopened.

**Copy store link** and **View store** help the owner share and inspect the public shop. Copying does not record delivery or mark a sale complete. The checklist is guidance, not a checkout restriction. Logos, descriptions, team invitations and WhatsApp automation remain optional. Managers, staff and agents do not see the owner checklist. No completion state is stored in the browser, so shops and devices remain independent. Removing required settings, running out of stock or fully refunding the only qualifying sale can reopen a step.

An owner-only weekly business summary now compares completed weeks and links to current payment, stock and commission attention. In-app weekly notifications and commission reminders have account opt-outs. The existing dashboard already shows payments awaiting review and products needing restock. Measure sustained value through active selling weeks and repeated use of order handling and reporting. Confirm with pilot interviews whether reminders save time.

## Later pilot decisions

Use owner feedback before building loyalty rewards, offers or product-specific replenishment and back-in-stock campaigns. Automatic check-ins and order summaries have an optional Cloud API integration requiring external setup. Manual drafts remain available alongside opt-in automation. Use the [manual scenarios](manual-pilot-testing.md) to evaluate it with a shop.

## Agent payment accountability

Owners set settlement frequency under Agent commissions. Both sides see payment dates and overdue payable balances. Existing promises are preserved; existing shops start on request. Original payout records remain the owner's assertion about an external transfer. Agents separately confirm receipt or report a problem, with response history and an owner notification. Financial disputes and refunds continue through the existing ledger. See [settlement rules and acceptance](commission-settlement-plan.md).

# KamerBiz database design

**Status:** Logical target model. Section 2 documents the physical MVP schema currently created by Flyway.  
**Recommended database:** PostgreSQL  
**Migration tool:** Flyway

This document translates the domain model into a practical first-release database structure. It is intentionally a logical design: column types, exact indexes and constraints should be reviewed alongside the first Flyway migrations.

## 1. Database design principles

- Use a relational model and explicit foreign keys.
- Use UUIDs (or another non-sequential public-safe identifier) for internal entity IDs. Public referral tokens and order tracking tokens must be separate, high-entropy values.
- Store money as integer amounts in the currency's smallest unit (for XAF, whole FCFA) or an appropriately constrained `NUMERIC`; never use floating-point types.
- Store an explicit ISO currency code with monetary values.
- Store timestamps as `TIMESTAMPTZ` in UTC.
- Use `created_at` and `updated_at` on mutable business records.
- Prefer status history/event tables for payment review, commission and payout changes.
- Use soft archival for catalogue/business records where historical orders may still reference them; do not cascade-delete financial history.
- Add `business_id` to vendor-owned records and index it as the leading column for tenant-scoped access patterns.

## 2. Current physical MVP schema

The following table lists core implemented records. Flyway migrations define the complete current schema; the commerce and agent API guides describe current behavior. Section 3 preserves the original target design and uses conceptual names that can differ from the implemented tables.

| Implemented table       | Current responsibility                                 | Important details                                                                                                                              |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_account`          | Global identity profile                                | Identity issuer and subject, email, display name and verification state.                                                                       |
| `business_account`      | Business tenant and public store profile               | Business name, unique slug, description, logo, contact details, address, city and region. There is no separate physical `store` table yet.     |
| `business_membership`   | Vendor team access                                     | Business, user and role with a unique business and user pair.                                                                                  |
| `product`               | Business catalogue                                     | Business scoped product code, name, description, category, price, stock, image URL and archive flag.                                           |
| `customer_order`        | Online orders and physical shop sales                  | Business, reference, tracking token hash, customer and delivery snapshots, order and fulfilment statuses, sales channel, total and timestamps. |
| `customer_order_item`   | Order line snapshots                                   | Product reference, product name, unit price, quantity and line total.                                                                          |
| `order_status_event`    | Order audit history                                    | Business and order, event type, old status, new status, optional actor user and creation timestamp.                                            |
| `shop_sale`             | Original shop payment receipt and retry key            | One receipt per order; business-scoped request key, payload hash, method, reference, optional agent code and recorder.                         |
| `agent_profile`         | Independent agent payout identity                      | Stable generated sales code for physical purchases, payout phone and registered recipient name.                                                |
| `payout_response_event` | Agent receipt response audit                           | Per-payout retry key, actor, prior/new receipt state, full reason, expected revision and time.                                                 |
| `agent_payout`          | Recorded external transfer and separate receipt status | Original amount, method, reference, date, allocations and recorder; separately versioned receipt status, reason and acknowledgement time.      |

Implementation details:

- Flyway V3 adds the public slug and store profile fields directly to `business_account`. A separate `store` table and a `published` flag are not implemented. A store is currently resolved by its business slug, and the public catalogue includes stocked, nonarchived, unmoderated products.
- Product prices are stored as `NUMERIC(14,2)`. Order totals, order item unit prices and line totals use `NUMERIC(18,2)` so the maximum supported cart can be represented without overflow.
- Order tracking tokens are generated as high entropy random values. Only their SHA 256 hexadecimal hashes are stored in `customer_order.tracking_token_hash`. The raw token is returned in the private tracking URL and is not stored.
- The unique constraint on `tracking_token_hash` already creates its lookup index. There is no additional tracking index.
- An order belongs to exactly one business. Customer contact and fulfilment details are stored as order snapshots. Customer accounts are not required.
- `order_status_event` records order creation, vendor acceptance or rejection, and fulfilment transitions. Guest checkout creation has no actor user. Vendor initiated transitions store the authenticated member.
- The current order schema includes independent payment status, vendor payment methods, payment submissions and append only payment review history. Payment evidence is stored in a dedicated private object storage bucket configured with `PAYMENT_EVIDENCE_BUCKET` (default `kamerbiz-payment-evidence`). Local Compose provisions this bucket without enabling anonymous downloads. Product images remain in the separate public product bucket. V600 records external refunds. V700 implements referral attribution, commissions and external payout receipts. Both parties transfer money outside KamerBiz.
- Current amounts are presented as FCFA. Multi currency support is not implemented.
- Public storefront and checkout errors on `GET /api/v1/public/stores/{slug}`, `POST /api/v1/public/stores/{slug}/orders` and `GET /api/v1/public/orders/track/{token}` use a JSON response with `status`, `error` and `message`. Unknown stores or tracking tokens return 404, invalid checkout input returns 400, and stock conflicts return 409. These errors are handled at the `PublicStoreController` boundary and do not expose an OAuth2 bearer challenge. Other methods on `/api/v1/public/**` still fall through to the security chain and return 401 with a bearer challenge, and unmatched public paths return the default Spring error body.
- The existing `NUMERIC(14,2)` product price supports the configured maximum of `999999999999.99`. The `NUMERIC(18,2)` order total and line amount columns support the full allowed cart of 50 distinct lines with up to 100 units each at that maximum price.

Applied Flyway migrations:

1. `V1__initial_schema.sql` - initial database schema.
2. `V2__identity_and_business_memberships.sql` - user accounts, platform roles, business accounts and memberships.
3. `V3__business_profile_and_store_slug.sql` - business profile, contact and public slug fields.
4. `V4__product_catalog.sql` - product catalogue.
5. `V5__product_import_batches.sql` - product import batch tracking.
6. `V6__product_image_filename.sql` - product image filename mapping.
7. `V7__product_image_cleanup.sql` - durable product image cleanup.
8. `V8__customer_orders.sql` - guest orders and order items.
9. `V9__order_status_events.sql` - order and fulfilment audit history.
10. `V10__vendor_payments.sql` - vendor payment methods, submissions and review history.
11. `V11__order_payment_status.sql` - independent payment status on customer orders.
12. `V12__checkout_reservations.sql` - reserved stock and checkout payment snapshots.
13. `V13__account_controls.sql` - account state, moderation and audit.
14. `V14__order_notifications.sql` - order and payment notifications.
15. `V600__order_refunds_and_evidence.sql` - refund ledger and evidence indexes.
16. `V601__order_item_tenancy.sql` - database-enforced order and product tenant matching.
17. `V700__sales_agent_network.sql` - agent profiles, promotions, browser attributions, immutable commission snapshots, events, external payouts and allocations.
18. `V800__commission_notifications.sql` - in-app commission and payout notifications.
19. `V801__agent_conversion_measurement.sql` - anonymous click measurement and financial report lookup indexes.
20. `V802__promotion_and_payout_contact_audit.sql` - promotion history and redacted payout contact audit.

21. `V803__record_stock_only_returns.sql` - stock-only return support.
22. `V804__workspace_and_notification_updates.sql` - unread indexes and payout-contact auditing.
23. `V805__order_status_links.sql` - separate read-only public order status links.
24. `V806__shop_team.sql` - team invitations, access grants and audit events.
25. `V807__customer_directory.sql` - customer matching, contact preferences and follow-ups.
26. `V808__restrict_commission_notifications.sql` - owner-only commission notices.
27. `V809__whatsapp_automation.sql` - optional connection, consent and message state.
28. `V810__whatsapp_message_previews.sql` - approved message previews.
29. `V811__product_photo_gallery.sql` - ordered product photos.
30. `V812__physical_shop_sales.sql` - sales channels, original shop receipts, stable agent codes and physical-sale customer matching.

31. `V813__commission_settlement.sql` - scheduled payment deadlines, first-payable timestamps and separately audited payee receipt responses.
32. `V814__agent_storefronts.sql` - private/published agent profiles, bounded profile photo and ordered referral-linked product selections.
33. `V815__owner_shop_verification.sql` - shop/owner review state, encrypted bounded image evidence, document access/review history, expiry and profile-change invalidation.
34. `V816__verification_review_safeguards.sql` - per-submission retention snapshots and current-revision reviewer document access.

The private verification tables are `shop_verification` (owner, decision, revision, notice and snapshotted retention), `verification_document` (bounded authenticated ciphertext per document kind) and `verification_event` (actor, action and application revision). See the [verification API](verification-api.md) for authorization and deletion behavior.

## 3. Proposed target tables

### Identity and access

| Table                 | Important fields                                                                           | Notes                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `app_user`            | `id`, `email`, `phone`, `password_hash` or identity-provider subject, `status`, timestamps | Global login identity. Do not duplicate a user for agent/vendor roles. |
| `business`            | `id`, `name`, `slug`, `status`, `default_currency`, timestamps                             | Tenant root.                                                           |
| `business_membership` | `id`, `business_id`, `user_id`, `role`, `status`, timestamps                               | Unique `(business_id, user_id)`. Roles such as owner/admin/staff.      |
| `agent_profile`       | `id`, `user_id`, `display_name`, `status`, timestamps                                      | Unique `user_id`; global across vendors.                               |

### Store, catalogue and stock

| Table                | Important fields                                                                                                                           | Notes                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `store`              | `id`, `business_id`, `public_slug`, `published`, `locale_default`, store settings                                                          | One store per business initially; unique `business_id` and `public_slug`.                                                                                                                        |
| `product_category`   | `id`, `business_id`, `name`, `status`                                                                                                      | Business-scoped.                                                                                                                                                                                 |
| `product`            | `id`, `business_id`, `category_id`, `sku`, `name`, `description`, `price_amount`, `currency`, `stock_quantity`, `status`                   | Unique `(business_id, id)` and optionally `(business_id, sku)`.                                                                                                                                  |
| `product_image`      | `id`, `business_id`, `product_id`, `object_key`, `sort_order`                                                                              | Private or public object access must be deliberate; never store raw file bytes in the row.                                                                                                       |
| `inventory_movement` | `id`, `business_id`, `product_id`, `movement_type`, `quantity_delta`, `reason`, `actor_user_id`, timestamp                                 | Auditable stock adjustments; do not rely only on a mutable stock number.                                                                                                                         |
| `product_promotion`  | `id`, `business_id`, `product_id`, `enabled`, `commission_type`, `commission_value`, `currency`, `terms_version`, `conditions`, timestamps | One current promotion configuration per product in the MVP. Changes increment `terms_version`. Consider a separate immutable terms-version table if terms history must be independently queried. |

### Referral and attribution

| Table                  | Important fields                                                                                                                                                                               | Notes                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `referral_link`        | `id`, `agent_profile_id`, `business_id`, `product_id`, `product_promotion_id`, `token_hash`, `status`, `created_at`                                                                            | Reusable link. Unique token hash; store a hash of the opaque token where feasible. Product/vendor relationship must match. |
| `referral_attribution` | `id`, `agent_profile_id`, `business_id`, `product_id`, `referral_link_id`, `visitor_key_hash`, optional `customer_id`, `clicked_at`, `expires_at`, `policy_version`, `terms_version`, `status` | Server-side attribution. Latest valid referral wins for the same product and visitor context. Do not expose visitor key.   |

### Customers, orders and fulfilment

| Table                | Important fields                                                                                                                                                                                        | Notes                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `customer`           | `id`, `business_id`, `name`, `phone`, optional `email`, timestamps                                                                                                                                      | Business-scoped. Customer account is not required. Avoid assuming a phone number is globally unique.                        |
| `customer_order`     | `id`, `business_id`, `customer_id` nullable, `order_number`, `status`, `currency`, totals, customer/contact/address snapshots, `tracking_token_hash`, timestamps                                        | Exactly one vendor. Unique `(business_id, order_number)` and unique tracking token hash.                                    |
| `order_item`         | `id`, `business_id`, `order_id`, `product_id`, product name/price snapshots, `quantity`, line totals, nullable `referral_attribution_id`, nullable `agent_profile_id`, commission terms snapshot fields | Product must belong to the same business as the order. Attribution optional.                                                |
| `fulfilment`         | `id`, `business_id`, `order_id`, `status`, method, delivery/pickup details, timestamps                                                                                                                  | MVP can start with one fulfilment per order; add item-level fulfilment records if partial fulfilment is required at launch. |
| `order_status_event` | `id`, `business_id`, `order_id`, `old_status`, `new_status`, `actor_user_id`, `note`, timestamp                                                                                                         | Audit order state changes.                                                                                                  |

### Payment

| Table                   | Important fields                                                                                                                                                                                             | Notes                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor_payment_method` | `id`, `business_id`, `method_type`, `recipient_name`, `payment_number`, `enabled`, `created_at`, `updated_at`                                                                                                | Store only the payment details needed to instruct customers. Never store PINs or account credentials.                                                                                         |
| `payment_submission`    | `id`, `business_id`, `order_id`, `payment_method_id`, `attempt_number`, `amount`, `transaction_reference`, `evidence_object_key`, `status`, `rejection_reason`, `submitted_at`, `reviewed_at`, `reviewed_by` | Evidence object is stored in a separate private bucket. A submission is not proof of payment.                                                                                                 |
| `payment_review`        | `id`, `business_id`, `payment_submission_id`, `reviewer_user_id`, `decision`, `note`, `reviewed_at`                                                                                                          | Append only decision history; reviewer must have access to the business. `customer_order.payment_status` is independent of order and fulfilment status. Acceptance requires VERIFIED payment. |

### Commission and vendor payouts

| Table                | Important fields                                                                                                                                                                                                                | Notes                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `agent_commission`   | `id`, `business_id`, `agent_profile_id`, `order_id`, `order_item_id`, `currency`, `commission_type_snapshot`, `commission_value_snapshot`, `basis_amount`, `quantity_snapshot`, `original_amount`, `current_status`, timestamps | At most one base commission per order item for the initial model; enforce a unique key on `order_item_id` where appropriate. |
| `commission_event`   | `id`, `business_id`, `agent_commission_id`, `event_type`, `amount_delta`, `from_status`, `to_status`, `reason`, `actor_user_id`, timestamp                                                                                      | Append-only history for payable, paid, reversed, disputed and adjustment events.                                             |
| `vendor_payout`      | `id`, `business_id`, `agent_profile_id`, `amount`, `currency`, `method`, `external_reference`, `note`, `recorded_by_user_id`, `paid_at`, timestamps                                                                             | Records an external vendor-to-agent payment; does not move money through KamerBiz.                                           |
| `vendor_payout_item` | `id`, `vendor_payout_id`, `agent_commission_id`, `allocated_amount`                                                                                                                                                             | Allows a payout to cover one or more commissions and supports partial settlement if the product policy permits it.           |

### Platform audit

| Table         | Important fields                                                                                                        | Notes                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `audit_event` | `id`, nullable `business_id`, nullable `actor_user_id`, `event_type`, `entity_type`, `entity_id`, `metadata`, timestamp | Do not put secrets, PINs, full payment evidence or unnecessary personal data in metadata. Restrict access. |

## 4. Critical constraints and indexes

Implement these in the database where possible, in addition to backend validation:

1. `business_membership`: unique `(business_id, user_id)`.
2. `agent_profile`: unique `user_id`.
3. `store`: unique `business_id` and unique `public_slug`.
4. `product`: unique `(business_id, id)`; optionally unique `(business_id, sku)` when SKU is supplied.
5. `product_promotion`: unique `(business_id, product_id)` for the single current promotion configuration.
6. `referral_link`: unique `token_hash`; foreign keys must ensure the promotion, product and business match.
7. `referral_attribution`: index `(visitor_key_hash, product_id, clicked_at DESC)` and `(agent_profile_id, clicked_at DESC)`; expiry must be after click time.
8. `customer_order`: unique `(business_id, order_number)` and unique `tracking_token_hash`.
9. `order_item`: enforce `(business_id, order_id)` references the order and `(business_id, product_id)` references the product. This prevents a product from another vendor entering an order.
10. `agent_commission`: unique `order_item_id` for the initial one-base-commission-per-item model; index `(business_id, current_status)` and `(agent_profile_id, current_status)`.
11. `vendor_payout_item`: prevent allocating more than the commission's remaining payable amount; enforce transactionally in the service layer and, where possible, with constraints.
12. All tenant-owned tables: indexes beginning with `business_id` for common lookups.

Use transactions when creating an order and its order items, attaching attribution, decrementing/reserving stock, recording payment reviews, and allocating commission payouts.

## 5. Attribution and order creation transaction

At checkout, the backend should:

1. Resolve the vendor-specific cart and reject products belonging to another vendor.
2. Re-check product status, current price and stock.
3. Resolve valid server-side attribution for each product using the browser visitor key and 30-day expiry.
4. Create the order with one `business_id` and snapshot customer/contact/delivery details.
5. Create each order item with product and price snapshots.
6. For attributed items, copy the agent, attribution reference, commission terms version and calculation inputs onto the item.
7. Create the pending commission record (or create it when order acceptance/payment rules require it, while preserving attribution snapshot).
8. Commit the order and related records atomically.

Do not accept `agent_id`, commission rate or vendor identity from the browser as authoritative checkout input.

## 6. Commission calculation and settlement

At checkout the database stores one immutable calculation snapshot per attributed order line. Order and refund triggers advance the balance and write events. Each vendor-recorded payout allocates its entire amount among payable commissions for one agent. Composite keys enforce vendor and agent ownership. A unique commission allocation and transactional request key prevent duplicate settlement.

[Physical ledger and API](agent-network-api.md) · [Pilot calculation rules](../06-decisions/ADR-0005-agent-attribution-and-settlement.md)

## 7. Data access and tenant isolation

- Every vendor API query must include the authorised `business_id` in the repository/service query.
- Never load an order by ID alone and then assume the user may access it.
- Use composite foreign keys for relationships that must remain inside one business.
- Agent APIs must scope commission and referral queries to the authenticated user's `agent_profile_id`.
- Agents must not see customer phone numbers, full delivery addresses or payment evidence by default.
- Public storefront APIs expose only published store and active public product fields.
- Consider PostgreSQL Row-Level Security as defence in depth, but do not treat it as a substitute for correct application authorization.

## 8. Future migration planning

The implemented migrations are listed in section 2. Future migrations should introduce the remaining target model in small, forward only steps, without rewriting or renumbering migrations that have already been applied.

Likely future areas include separate store publication settings, customer records, item-level fulfilment records and broader audit events. Add each only when its workflow is being implemented.

Keep each migration small and reviewed. Use Testcontainers to verify foreign keys, uniqueness, tenant boundaries, transaction behaviour and commission calculations against PostgreSQL.

## 9. Not decided by this schema

Future policy decisions include cross-device attribution and additional identity verification. Track these in `docs/06-decisions/open-questions.md` before implementing the relevant behaviour.

## Personal agent collections (V814)

`agent_storefront` has one row per enrolled agent, a unique stable slug, name/introduction, draft/published state, edit revision and optional bounded PNG photo with its own revision. `agent_storefront_product` stores up to 100 ordered distinct products with unique positions 0–99. Its composite referral-link foreign key binds every selection to the same agent's opaque product link. Public eligibility is evaluated at read/visit time; unavailable selections remain editable without touching order or commission history. Photo bytes participate in the normal database backup and restore.

## Account attention

V817 adds `account_attention_preference`, keyed by user with independent reminder/weekly flags and an optimistic revision, and `account_attention_notice`, keyed by recipient, shop, audience, kind and period. The latter has a unique deduplication constraint and a cadence index. Scheduler writes its notice and corresponding `account_notification` in one transaction under a database advisory lock. Notices contain no ID evidence, customer contact or payment instructions; their private financial details are resolved under current authorization when read. Preference revisions and notice/notification counts are included in the synthetic restore rehearsal. Sharing cards are generated on demand and add no stored public evidence, clicks or commissions.

## Email delivery outcomes

V818 adds safe failure category/time to `account_notification` and delivery status/acceptance/failure metadata to `team_invitation`. Existing invitation rows default to `NONE`; no old token is reconstructed or queued. SMTP replies and raw invitation tokens are not stored. Notification requeue uses a conditional atomic update and the existing platform audit table. The synthetic restore comparison includes email attempt/acceptance totals, invitation outcomes and retry audits.

## Pilot feedback fields (V819)

- `agent_profile.sales_code` is assigned by the application as a readable name prefix plus six digits, with uniqueness/collision retries. Updating payout details preserves the code. `legacy_sales_code` preserves each migrated historical code as a unique alias accepted by physical-sale attribution. The column retains a database fallback default for inserts outside the application.
- `vendor_payment_method.withdrawal_fee` is a fixed FCFA amount, default zero, constrained to 0–100,000. `customer_order.withdrawal_fee` snapshots the selected charge, so later payment-method edits do not alter existing order totals. The charge is separate from agent commission calculations.
- `agent_payout_evidence` stores one immutable proof per payout: `payout_id` primary/foreign key, whitelisted `content_type`, `contents` (1–2,097,152 bytes) and `recorded_at`. Access is private to the paying shop owner and receiving agent. Synthetic recovery compares counts, byte lengths and per-record checksums alongside the financial aggregates.

## Guest stock alerts (V821)

`stock_alert_subscription` stores one product/email pair with language, consent-confirmation state, expiry, delivery attempts and safe failure category. Only SHA-256 token hashes are persisted. `stock_alert_unsubscribe_token` retains each issued delivery token hash so links survive uncertain SMTP attempts; deletion cascades with the subscription. `stock_alert_confirmation_request` retains hashed addresses for anonymous delivery limits. Confirmation requests serialize under a transaction advisory lock; the worker uses `FOR UPDATE SKIP LOCKED`.

Hourly cleanup removes expired pending requests after 24 hours, active subscriptions after 90 days, sent/cancelled records after 30 days (or earlier subscription expiry), and request-limit hashes after 24 hours. These tables are included in normal PostgreSQL backups. Subscriber addresses and bearer links have no vendor listing endpoint.

ALTER TABLE customer_order ADD COLUMN refunded_amount NUMERIC(18,2) NOT NULL DEFAULT 0
    CHECK (refunded_amount >= 0 AND refunded_amount <= total_amount);

ALTER TABLE customer_order_item
    ADD CONSTRAINT uq_order_item_order_id UNIQUE (order_id, id);

CREATE TABLE order_refund (
    id UUID PRIMARY KEY,
    business_id UUID NOT NULL,
    order_id UUID NOT NULL,
    order_item_id UUID,
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    returned_quantity INTEGER NOT NULL CHECK (returned_quantity >= 0),
    reference VARCHAR(120) NOT NULL CHECK (length(trim(reference)) > 0),
    reason VARCHAR(500) NOT NULL CHECK (length(trim(reason)) > 0),
    recorded_by UUID NOT NULL REFERENCES user_account(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_key UUID NOT NULL,
    FOREIGN KEY (business_id, order_id) REFERENCES customer_order(business_id, id),
    FOREIGN KEY (order_id, order_item_id) REFERENCES customer_order_item(order_id, id),
    CHECK (order_item_id IS NOT NULL OR returned_quantity = 0),
    UNIQUE (order_id, request_key)
);
CREATE UNIQUE INDEX uq_refund_line_transfer
    ON order_refund(order_id, order_item_id, lower(reference)) NULLS NOT DISTINCT;
CREATE INDEX ix_refund_vendor_created ON order_refund(business_id, recorded_at DESC);

ALTER TABLE payment_submission ADD COLUMN evidence_sha256 VARCHAR(64);
CREATE INDEX ix_receipt_hash_lookup ON payment_submission(business_id, evidence_sha256)
    WHERE evidence_sha256 IS NOT NULL;
CREATE INDEX ix_receipt_reference_lookup
    ON payment_submission(business_id, payment_method_id, lower(transaction_reference))
    WHERE transaction_reference IS NOT NULL;

-- Existing shoppers with rejected evidence receive a fresh resubmission window during rollout.
UPDATE customer_order SET reservation_expires_at = greatest(reservation_expires_at, now() + interval '15 minutes')
WHERE order_status = 'NEW' AND payment_status = 'REJECTED' AND reservation_expires_at IS NOT NULL;
CREATE INDEX ix_order_rejected_reservation_expiry ON customer_order(reservation_expires_at)
    WHERE order_status = 'NEW' AND payment_status = 'REJECTED' AND reservation_expires_at IS NOT NULL;

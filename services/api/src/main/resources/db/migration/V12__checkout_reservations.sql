ALTER TABLE business_account
    ADD COLUMN delivery_fee NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0);

ALTER TABLE customer_order
    ADD COLUMN reservation_expires_at TIMESTAMPTZ,
    ADD COLUMN checkout_payment_method_id UUID,
    ADD COLUMN checkout_recipient_name VARCHAR(160),
    ADD COLUMN checkout_payment_number VARCHAR(32),
    ADD CONSTRAINT fk_checkout_payment_method FOREIGN KEY (business_id, checkout_payment_method_id)
        REFERENCES vendor_payment_method(business_id, id);

CREATE INDEX ix_order_pending_reservation_expiry
    ON customer_order(reservation_expires_at)
    WHERE order_status = 'NEW' AND payment_status = 'UNPAID' AND reservation_expires_at IS NOT NULL;

ALTER TABLE payment_submission ALTER COLUMN evidence_object_key DROP NOT NULL;
ALTER TABLE payment_submission ADD CONSTRAINT ck_payment_submission_has_evidence
    CHECK (transaction_reference IS NOT NULL OR evidence_object_key IS NOT NULL);

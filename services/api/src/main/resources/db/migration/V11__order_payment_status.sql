ALTER TABLE customer_order
    ADD COLUMN payment_status VARCHAR(24) NOT NULL DEFAULT 'UNPAID';

ALTER TABLE customer_order
    ADD CONSTRAINT ck_customer_order_payment_status
    CHECK (payment_status IN ('UNPAID', 'SUBMITTED', 'VERIFIED', 'REJECTED'));

CREATE INDEX ix_customer_order_business_payment_status
    ON customer_order (business_id, payment_status, created_at DESC);

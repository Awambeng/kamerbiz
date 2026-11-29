CREATE TABLE vendor_payment_method (
    id UUID PRIMARY KEY,
    business_id UUID NOT NULL REFERENCES business_account(id) ON DELETE CASCADE,
    method_type VARCHAR(24) NOT NULL,
    recipient_name VARCHAR(160) NOT NULL,
    payment_number VARCHAR(32) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_vendor_payment_method_type CHECK (method_type IN ('MTN_MOMO','ORANGE_MONEY')),
    CONSTRAINT uq_vendor_payment_method_business_type UNIQUE (business_id, method_type),
    CONSTRAINT uq_vendor_payment_method_business_id UNIQUE (business_id, id)
);
ALTER TABLE customer_order ADD CONSTRAINT uq_customer_order_business_id UNIQUE (business_id, id);

CREATE TABLE payment_submission (
    id UUID PRIMARY KEY,
    business_id UUID NOT NULL,
    order_id UUID NOT NULL,
    payment_method_id UUID NOT NULL,
    attempt_number INTEGER NOT NULL,
    amount NUMERIC(18,2) NOT NULL,
    transaction_reference VARCHAR(120),
    evidence_object_key VARCHAR(500) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
    rejection_reason VARCHAR(500),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID,
    CONSTRAINT fk_payment_submission_order FOREIGN KEY (business_id, order_id)
        REFERENCES customer_order(business_id, id),
    CONSTRAINT uq_payment_submission_business_id UNIQUE (business_id, id),
    CONSTRAINT fk_payment_submission_method FOREIGN KEY (business_id, payment_method_id)
        REFERENCES vendor_payment_method(business_id, id),
    CONSTRAINT uq_payment_submission_attempt UNIQUE (order_id, attempt_number),
    CONSTRAINT ck_payment_submission_attempt CHECK (attempt_number > 0),
    CONSTRAINT ck_payment_submission_amount CHECK (amount > 0),
    CONSTRAINT ck_payment_submission_status CHECK (status IN ('SUBMITTED','VERIFIED','REJECTED'))
);
CREATE TABLE payment_review (
    id UUID PRIMARY KEY,
    business_id UUID NOT NULL,
    payment_submission_id UUID NOT NULL,
    reviewer_user_id UUID NOT NULL,
    decision VARCHAR(16) NOT NULL,
    note VARCHAR(500),
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_review_submission FOREIGN KEY (business_id, payment_submission_id)
        REFERENCES payment_submission(business_id, id),
    CONSTRAINT ck_payment_review_decision CHECK (decision IN ('VERIFIED','REJECTED'))
);
CREATE INDEX ix_payment_method_business_enabled ON vendor_payment_method(business_id, enabled);
CREATE INDEX ix_payment_submission_order_attempt ON payment_submission(order_id, attempt_number DESC);
CREATE INDEX ix_payment_submission_business_status ON payment_submission(business_id, status, submitted_at DESC);
CREATE INDEX ix_payment_review_submission ON payment_review(payment_submission_id, reviewed_at);

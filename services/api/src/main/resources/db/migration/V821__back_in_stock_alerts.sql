CREATE TABLE stock_alert_subscription (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES product(id),
    email varchar(254) NOT NULL,
    language varchar(2) NOT NULL CHECK (language IN ('en','fr')),
    state varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','ACTIVE','SENT','CANCELLED')),
    confirmation_hash char(64) NOT NULL UNIQUE,
    confirmation_expires_at timestamptz NOT NULL,
    confirmation_status varchar(7) NOT NULL DEFAULT 'PENDING' CHECK (confirmation_status IN ('PENDING','SENT','FAILED')),
    requested_at timestamptz NOT NULL DEFAULT now(),
    activated_at timestamptz,
    sent_at timestamptz,
    cancelled_at timestamptz,
    expires_at timestamptz NOT NULL DEFAULT now()+interval '90 days',
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
    next_attempt timestamptz NOT NULL DEFAULT now(),
    failure_kind varchar(14),
    UNIQUE (product_id,email)
);
CREATE INDEX ix_stock_alert_queue ON stock_alert_subscription(next_attempt,id) WHERE state='ACTIVE' AND attempts<8;
CREATE TABLE stock_alert_unsubscribe_token (
    token_hash char(64) PRIMARY KEY,
    subscription_id uuid NOT NULL REFERENCES stock_alert_subscription(id) ON DELETE CASCADE
);
CREATE INDEX ix_stock_alert_unsubscribe_subscription ON stock_alert_unsubscribe_token(subscription_id);
CREATE TABLE stock_alert_confirmation_request (
    email_hash char(64) NOT NULL,
    requested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_stock_alert_confirmation_address ON stock_alert_confirmation_request(email_hash,requested_at);
CREATE INDEX ix_stock_alert_confirmation_time ON stock_alert_confirmation_request(requested_at);

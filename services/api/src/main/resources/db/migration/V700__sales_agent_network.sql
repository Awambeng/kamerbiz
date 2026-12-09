CREATE TABLE agent_profile (
    user_id uuid PRIMARY KEY REFERENCES user_account(id),
    payout_phone varchar(13) NOT NULL CHECK (payout_phone ~ '^\+2376[0-9]{8}$'),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_promotion (
    product_id uuid PRIMARY KEY REFERENCES product(id),
    enabled boolean NOT NULL,
    kind varchar(7) NOT NULL CHECK (kind IN ('FIXED','PERCENT')),
    value numeric(14,2) NOT NULL CHECK (value > 0 AND (kind <> 'PERCENT' OR value <= 100)
        AND (kind <> 'FIXED' OR value = trunc(value))),
    conditions varchar(500) NOT NULL,
    updated_by uuid NOT NULL REFERENCES user_account(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral_link (
    token varchar(43) PRIMARY KEY,
    product_id uuid NOT NULL REFERENCES product_promotion(product_id),
    agent_id uuid NOT NULL REFERENCES agent_profile(user_id),
    clicks bigint NOT NULL DEFAULT 0,
    UNIQUE (agent_id, product_id),
    UNIQUE (token, product_id, agent_id)
);

CREATE TABLE referral_attribution (
    browser_hash char(64) NOT NULL,
    product_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    token varchar(43) NOT NULL,
    clicked_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    kind varchar(7) NOT NULL,
    value numeric(14,2) NOT NULL,
    conditions varchar(500) NOT NULL,
    PRIMARY KEY (browser_hash, product_id),
    FOREIGN KEY (token,product_id,agent_id) REFERENCES referral_link(token,product_id,agent_id)
);
CREATE INDEX ix_attribution_expiry ON referral_attribution(expires_at);

ALTER TABLE customer_order_item ADD CONSTRAINT uq_order_item_product UNIQUE (order_id,id,product_id);

CREATE TABLE agent_commission (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    order_id uuid NOT NULL,
    order_item_id uuid NOT NULL UNIQUE,
    product_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    token varchar(43) NOT NULL,
    clicked_at timestamptz NOT NULL,
    kind varchar(7) NOT NULL,
    value numeric(14,2) NOT NULL,
    conditions varchar(500) NOT NULL,
    policy_version integer NOT NULL DEFAULT 1,
    currency char(3) NOT NULL DEFAULT 'XAF' CHECK (currency='XAF'),
    quantity integer NOT NULL CHECK (quantity > 0),
    basis numeric(18,2) NOT NULL CHECK (basis > 0),
    original_amount numeric(18,0) NOT NULL CHECK (original_amount >= 0 AND original_amount <= basis),
    amount numeric(18,0) NOT NULL CHECK (amount BETWEEN 0 AND original_amount),
    status varchar(10) NOT NULL CHECK (status IN ('PENDING','PAYABLE','PAID','REVERSED','DISPUTED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (business_id,order_id) REFERENCES customer_order(business_id,id),
    FOREIGN KEY (business_id,product_id) REFERENCES product(business_id,id),
    FOREIGN KEY (order_id,order_item_id,product_id) REFERENCES customer_order_item(order_id,id,product_id),
    FOREIGN KEY (token,product_id,agent_id) REFERENCES referral_link(token,product_id,agent_id),
    UNIQUE (id,business_id,agent_id)
);
CREATE INDEX ix_commission_agent ON agent_commission(agent_id,created_at DESC,id);
CREATE INDEX ix_commission_business ON agent_commission(business_id,created_at DESC,id);
CREATE INDEX ix_commission_order ON agent_commission(order_id);

CREATE TABLE commission_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    commission_id uuid NOT NULL REFERENCES agent_commission(id),
    prior_status varchar(10),
    status varchar(10) NOT NULL,
    amount numeric(18,0) NOT NULL,
    actor_id uuid REFERENCES user_account(id),
    reason varchar(500) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_commission_event_history ON commission_event(commission_id,id);

CREATE TABLE agent_payout (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES business_account(id),
    agent_id uuid NOT NULL REFERENCES agent_profile(user_id),
    amount numeric(18,0) NOT NULL CHECK (amount > 0),
    method varchar(16) NOT NULL CHECK (method IN ('MTN_MOMO','ORANGE_MONEY','CASH','BANK')),
    reference varchar(120) NOT NULL,
    paid_on date NOT NULL,
    request_key uuid NOT NULL,
    recorded_by uuid NOT NULL REFERENCES user_account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id,request_key),
    UNIQUE (business_id,method,reference),
    UNIQUE (id,business_id,agent_id)
);
CREATE INDEX ix_payout_agent ON agent_payout(agent_id,created_at DESC,id);
CREATE INDEX ix_payout_business ON agent_payout(business_id,created_at DESC,id);

CREATE TABLE payout_item (
    commission_id uuid PRIMARY KEY,
    business_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    payout_id uuid NOT NULL,
    amount numeric(18,0) NOT NULL CHECK (amount > 0),
    FOREIGN KEY (commission_id,business_id,agent_id) REFERENCES agent_commission(id,business_id,agent_id),
    FOREIGN KEY (payout_id,business_id,agent_id) REFERENCES agent_payout(id,business_id,agent_id)
);
CREATE INDEX ix_payout_items ON payout_item(payout_id);

-- Apply transitions and their audit events together, regardless of which order workflow writes the row.
CREATE FUNCTION agent_order_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    WITH candidates AS MATERIALIZED (
        SELECT c.id,c.status AS prior_status,
            CASE WHEN NEW.order_status='COMPLETED' AND c.amount>0 THEN 'PAYABLE' ELSE 'REVERSED' END AS next_status
        FROM agent_commission c WHERE c.order_id=NEW.id
          AND ((c.status='PENDING' AND NEW.order_status='COMPLETED' AND NEW.payment_status='VERIFIED'
                AND NEW.fulfilment_status IN ('COMPLETED','DELIVERED'))
               OR (c.status IN ('PENDING','DISPUTED') AND NEW.order_status IN ('CANCELLED','EXPIRED','REJECTED')))
        ORDER BY c.id FOR UPDATE
    ), changed AS (
        UPDATE agent_commission c SET status=t.next_status,amount=CASE WHEN t.next_status='REVERSED' THEN 0 ELSE c.amount END
        FROM candidates t WHERE c.id=t.id RETURNING c.id,t.prior_status,c.status,c.amount
    )
    INSERT INTO commission_event(commission_id,prior_status,status,amount,reason)
        SELECT id,prior_status,status,amount,'ORDER_' || NEW.order_status FROM changed;
    RETURN NEW;
END $$;
CREATE TRIGGER agent_order_transition AFTER UPDATE OF payment_status,order_status,fulfilment_status
    ON customer_order FOR EACH ROW EXECUTE FUNCTION agent_order_changed();

CREATE FUNCTION agent_line_refunded() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    c agent_commission%ROWTYPE;
    refunded numeric;
    returned integer;
    remaining numeric;
    next_status varchar(10);
BEGIN
    SELECT * INTO c FROM agent_commission WHERE order_item_id=NEW.order_item_id FOR UPDATE;
    IF NOT FOUND THEN RETURN NEW; END IF;
    SELECT sum(amount),sum(returned_quantity) INTO refunded,returned FROM order_refund WHERE order_item_id=NEW.order_item_id;
    remaining := least(round(c.original_amount * greatest(c.basis-refunded,0)/c.basis),
        round(c.original_amount * greatest(c.quantity-returned,0)/c.quantity));
    next_status := CASE WHEN remaining=0 THEN 'REVERSED'
        WHEN c.status='PAID' AND remaining<c.amount THEN 'DISPUTED'
        ELSE c.status END;
    UPDATE agent_commission SET amount=remaining,status=next_status WHERE id=c.id;
    INSERT INTO commission_event(commission_id,prior_status,status,amount,actor_id,reason)
        VALUES(c.id,c.status,next_status,remaining,NEW.recorded_by,'REFUND ' || NEW.id);
    RETURN NEW;
END $$;
CREATE TRIGGER agent_refund_transition AFTER INSERT ON order_refund
    FOR EACH ROW WHEN (NEW.order_item_id IS NOT NULL) EXECUTE FUNCTION agent_line_refunded();

-- The original earning calculation is a permanent record. Only balance and state may be adjusted.
CREATE FUNCTION keep_commission_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (to_jsonb(NEW) - 'amount' - 'status') <> (to_jsonb(OLD) - 'amount' - 'status') THEN
        RAISE EXCEPTION 'Commission snapshot is immutable';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER protect_commission_snapshot BEFORE UPDATE ON agent_commission
    FOR EACH ROW EXECUTE FUNCTION keep_commission_snapshot();

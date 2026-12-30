-- Disputes close only when the vendor and agent agree. Payout records remain immutable.
CREATE TABLE commission_resolution (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    commission_id uuid NOT NULL REFERENCES agent_commission(id),
    proposed_by uuid NOT NULL REFERENCES user_account(id),
    proposed_side varchar(6) NOT NULL CHECK(proposed_side IN ('VENDOR','AGENT')),
    reason varchar(500) NOT NULL CHECK(length(btrim(reason))>0),
    expected_event bigint NOT NULL,
    expected_amount numeric(18,0) NOT NULL,
    proposed_status varchar(10) NOT NULL CHECK(proposed_status IN ('PENDING','PAYABLE','PAID','REVERSED')),
    status varchar(10) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACCEPTED','DECLINED','WITHDRAWN','STALE')),
    responded_by uuid REFERENCES user_account(id),
    response_reason varchar(500),
    created_at timestamptz NOT NULL DEFAULT now(),
    responded_at timestamptz
);
CREATE UNIQUE INDEX ix_resolution_pending ON commission_resolution(commission_id) WHERE status='PENDING';
CREATE INDEX ix_resolution_history ON commission_resolution(commission_id,created_at DESC,id);

CREATE FUNCTION notify_resolution_party() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c agent_commission%ROWTYPE; recipient_side text; event_kind text;
BEGIN
    IF TG_OP='UPDATE' AND NEW.status NOT IN ('DECLINED','WITHDRAWN') THEN RETURN NEW; END IF;
    SELECT * INTO STRICT c FROM agent_commission WHERE id=NEW.commission_id;
    recipient_side:=CASE WHEN TG_OP='INSERT' OR NEW.status='WITHDRAWN'
        THEN CASE WHEN NEW.proposed_side='VENDOR' THEN 'AGENT' ELSE 'VENDOR' END
        ELSE NEW.proposed_side END;
    event_kind:=CASE WHEN TG_OP='INSERT' THEN 'COMMISSION_RESOLUTION_PROPOSED'
        WHEN NEW.status='DECLINED' THEN 'COMMISSION_RESOLUTION_DECLINED'
        ELSE 'COMMISSION_RESOLUTION_WITHDRAWN' END;
    IF recipient_side='AGENT' THEN
        INSERT INTO account_notification(user_id,kind,reference) VALUES(c.agent_id,event_kind,c.id::text);
    ELSE
        INSERT INTO account_notification(user_id,kind,reference)
            SELECT m.user_id,event_kind,c.id::text FROM business_membership m
            JOIN user_account u ON u.id=m.user_id AND u.status='ACTIVE'
            WHERE m.business_id=c.business_id AND m.role='OWNER';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER notify_resolution AFTER INSERT OR UPDATE OF status ON commission_resolution
    FOR EACH ROW EXECUTE FUNCTION notify_resolution_party();

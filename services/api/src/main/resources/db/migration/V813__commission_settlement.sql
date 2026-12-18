ALTER TABLE business_account
    ADD COLUMN settlement_mode varchar(12) NOT NULL DEFAULT 'ON_REQUEST' CHECK(settlement_mode IN ('ON_REQUEST','DAILY','WEEKLY','MONTHLY')),
    ADD COLUMN settlement_weekday integer NOT NULL DEFAULT 5 CHECK(settlement_weekday BETWEEN 1 AND 7),
    ADD COLUMN settlement_monthday integer NOT NULL DEFAULT 1 CHECK(settlement_monthday BETWEEN 1 AND 31),
    ADD COLUMN settlement_revision integer NOT NULL DEFAULT 0;
ALTER TABLE agent_commission ADD COLUMN payable_at timestamptz, ADD COLUMN due_on date;
CREATE OR REPLACE FUNCTION keep_commission_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (to_jsonb(NEW)-'amount'-'status'-'payable_at'-'due_on') <> (to_jsonb(OLD)-'amount'-'status'-'payable_at'-'due_on') THEN
        RAISE EXCEPTION 'Commission snapshot is immutable';
    END IF;
    RETURN NEW;
END $$;
UPDATE agent_commission c SET payable_at=(SELECT min(created_at) FROM commission_event e WHERE e.commission_id=c.id AND e.status='PAYABLE');

CREATE FUNCTION next_settlement_date(mode text,weekday integer,monthday integer,eligible date)
RETURNS date LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE first_day date; candidate date;
BEGIN
    IF mode='ON_REQUEST' THEN RETURN NULL; END IF;
    IF mode='DAILY' THEN RETURN eligible; END IF;
    IF mode='WEEKLY' THEN RETURN eligible+((weekday-extract(isodow FROM eligible)::integer+7)%7); END IF;
    first_day:=date_trunc('month',eligible)::date;
    candidate:=first_day+least(monthday,extract(day FROM (first_day+interval '1 month - 1 day'))::integer)-1;
    IF candidate<eligible THEN
        first_day:=(first_day+interval '1 month')::date;
        candidate:=first_day+least(monthday,extract(day FROM (first_day+interval '1 month - 1 day'))::integer)-1;
    END IF;
    RETURN candidate;
END $$;
CREATE FUNCTION keep_commission_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='UPDATE' THEN
        NEW.payable_at:=coalesce(OLD.payable_at,NEW.payable_at);
        NEW.due_on:=coalesce(OLD.due_on,NEW.due_on);
    END IF;
    IF NEW.status='PAYABLE' THEN
        NEW.payable_at:=coalesce(NEW.payable_at,now());
        IF NEW.due_on IS NULL THEN
            SELECT next_settlement_date(settlement_mode,settlement_weekday,settlement_monthday,(now() AT TIME ZONE 'Africa/Douala')::date)
                INTO NEW.due_on FROM business_account WHERE id=NEW.business_id;
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER commission_deadline BEFORE INSERT OR UPDATE ON agent_commission
    FOR EACH ROW EXECUTE FUNCTION keep_commission_deadline();
CREATE INDEX commission_unpaid_deadlines ON agent_commission(business_id,agent_id,due_on) WHERE status='PAYABLE';

ALTER TABLE agent_payout
    ADD COLUMN receipt_status varchar(10) NOT NULL DEFAULT 'RECORDED' CHECK(receipt_status IN ('RECORDED','CONFIRMED','DISPUTED')),
    ADD COLUMN receipt_reason varchar(500) NOT NULL DEFAULT '',
    ADD COLUMN receipt_at timestamptz,
    ADD COLUMN receipt_revision integer NOT NULL DEFAULT 0;
CREATE TABLE payout_response_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_id uuid NOT NULL REFERENCES agent_payout,
    request_key uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES user_account,
    prior_status varchar(10) NOT NULL,
    status varchar(10) NOT NULL CHECK(status IN ('CONFIRMED','DISPUTED')),
    reason varchar(500) NOT NULL,
    expected_revision integer NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(payout_id,request_key)
);
CREATE INDEX payout_response_history ON payout_response_event(payout_id,recorded_at,id);

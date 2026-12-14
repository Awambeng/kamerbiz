CREATE FUNCTION notify_commission_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c agent_commission%ROWTYPE;
BEGIN
    SELECT * INTO STRICT c FROM agent_commission WHERE id=NEW.commission_id;
    INSERT INTO account_notification(user_id,kind,reference) VALUES(c.agent_id,'COMMISSION_'||NEW.status,c.id::text);
    IF NEW.status='DISPUTED' OR NEW.prior_status='DISPUTED' THEN
        PERFORM notify_business_members(c.business_id,'COMMISSION_'||NEW.status,c.id::text);
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER notify_commission AFTER INSERT ON commission_event
    FOR EACH ROW EXECUTE FUNCTION notify_commission_event();

CREATE FUNCTION notify_payout() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO account_notification(user_id,kind,reference) VALUES(NEW.agent_id,'PAYOUT_RECORDED',NEW.id::text);
    RETURN NEW;
END; $$;
CREATE TRIGGER notify_payout AFTER INSERT ON agent_payout FOR EACH ROW EXECUTE FUNCTION notify_payout();

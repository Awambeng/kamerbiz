-- Routine progress belongs in order history. Inbox entries represent work or exceptions.
CREATE OR REPLACE FUNCTION notify_business_members(bid uuid, event_kind text, order_reference text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO account_notification(user_id,kind,reference)
    SELECT m.user_id,event_kind,order_reference
    FROM business_membership m JOIN user_account u ON u.id=m.user_id
    WHERE m.business_id=bid AND u.status='ACTIVE'
      AND (NOT starts_with(event_kind,'COMMISSION_') OR m.role='OWNER')
      AND (event_kind<>'PAYMENT_SUBMITTED' OR m.role IN ('OWNER','MANAGER'));
$$;

CREATE OR REPLACE FUNCTION notify_order_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.sales_channel<>'SHOP' AND (NEW.reservation_expires_at IS NULL OR NEW.payment_status<>'UNPAID') THEN
      PERFORM notify_business_members(NEW.business_id,'NEW_ORDER',NEW.reference);
    END IF;
  ELSIF OLD.payment_status<>NEW.payment_status AND NEW.payment_status='SUBMITTED' THEN
    PERFORM notify_business_members(NEW.business_id,'PAYMENT_SUBMITTED',NEW.reference);
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION notify_payment_handoff() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.decision='VERIFIED' THEN
    INSERT INTO account_notification(user_id,kind,reference)
      SELECT m.user_id,'ORDER_READY',o.reference FROM payment_submission p
      JOIN customer_order o ON o.id=p.order_id
      JOIN business_membership m ON m.business_id=o.business_id
      JOIN user_account u ON u.id=m.user_id AND u.status='ACTIVE'
      WHERE p.id=NEW.payment_submission_id AND m.user_id<>NEW.reviewer_user_id;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notify_payment_team AFTER INSERT ON payment_review
  FOR EACH ROW EXECUTE FUNCTION notify_payment_handoff();

CREATE FUNCTION notify_order_exception() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.event_type='ORDER' AND NEW.new_status IN ('CANCELLED','REJECTED') THEN
    INSERT INTO account_notification(user_id,kind,reference)
      SELECT m.user_id,'ORDER_'||NEW.new_status,o.reference FROM customer_order o
      JOIN business_membership m ON m.business_id=o.business_id
      JOIN user_account u ON u.id=m.user_id AND u.status='ACTIVE'
      WHERE o.id=NEW.order_id AND o.payment_status NOT IN ('UNPAID','REJECTED')
        AND m.user_id IS DISTINCT FROM NEW.actor_user_id;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notify_order_team_exception AFTER INSERT ON order_status_event
  FOR EACH ROW EXECUTE FUNCTION notify_order_exception();

CREATE OR REPLACE FUNCTION notify_commission_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c agent_commission%ROWTYPE;
BEGIN
  SELECT * INTO STRICT c FROM agent_commission WHERE id=NEW.commission_id;
  IF c.agent_id IS DISTINCT FROM NEW.actor_id THEN
    INSERT INTO account_notification(user_id,kind,reference) VALUES(c.agent_id,'COMMISSION_'||NEW.status,c.id::text);
  END IF;
  IF NEW.status='DISPUTED' OR NEW.prior_status='DISPUTED' THEN
    INSERT INTO account_notification(user_id,kind,reference)
      SELECT m.user_id,'COMMISSION_'||NEW.status,c.id::text FROM business_membership m
      JOIN user_account u ON u.id=m.user_id AND u.status='ACTIVE'
      WHERE m.business_id=c.business_id AND m.role='OWNER' AND m.user_id IS DISTINCT FROM NEW.actor_id;
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION notify_refund_team() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO account_notification(user_id,kind,reference)
    SELECT m.user_id,'REFUND_RECORDED',o.reference FROM customer_order o
    JOIN business_membership m ON m.business_id=o.business_id
    JOIN user_account u ON u.id=m.user_id AND u.status='ACTIVE'
    WHERE o.id=NEW.order_id AND m.user_id<>NEW.recorded_by
      AND (m.role='OWNER' OR (m.role='MANAGER' AND m.refund_grant));
  RETURN NEW;
END; $$;
CREATE TRIGGER notify_refund_team AFTER INSERT ON order_refund
  FOR EACH ROW EXECUTE FUNCTION notify_refund_team();

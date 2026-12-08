CREATE FUNCTION notify_business_members(bid uuid, event_kind text, order_reference text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO account_notification(user_id,kind,reference)
    SELECT m.user_id,event_kind,order_reference FROM business_membership m
    JOIN user_account u ON u.id=m.user_id
    WHERE m.business_id=bid AND u.status='ACTIVE';
$$;
CREATE FUNCTION notify_order_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM notify_business_members(NEW.business_id,'NEW_ORDER',NEW.reference);
  ELSE
    IF OLD.payment_status <> NEW.payment_status THEN
      PERFORM notify_business_members(NEW.business_id,'PAYMENT_'||NEW.payment_status,NEW.reference);
    END IF;
    IF OLD.order_status <> NEW.order_status THEN
      PERFORM notify_business_members(NEW.business_id,'ORDER_'||NEW.order_status,NEW.reference);
    END IF;
    IF OLD.fulfilment_status <> NEW.fulfilment_status THEN
      PERFORM notify_business_members(NEW.business_id,'FULFILMENT_'||NEW.fulfilment_status,NEW.reference);
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notify_order_changes AFTER INSERT OR UPDATE OF payment_status,order_status,fulfilment_status
ON customer_order FOR EACH ROW EXECUTE FUNCTION notify_order_changes();

ALTER TABLE account_notification ADD COLUMN email_sent_at timestamptz,
    ADD COLUMN email_attempts integer NOT NULL DEFAULT 0,
    ADD COLUMN email_next_attempt timestamptz NOT NULL DEFAULT now();
CREATE INDEX ix_notification_delivery ON account_notification(email_next_attempt,id) WHERE email_sent_at IS NULL AND email_attempts < 8;

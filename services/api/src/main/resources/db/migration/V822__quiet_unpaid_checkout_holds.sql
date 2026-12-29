-- A checkout hold stays private to the customer until the payment arrives.
-- The vendor hears about the order when the payment arrives, and about the
-- close-out only when the order had a payment to review.
CREATE OR REPLACE FUNCTION notify_order_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.sales_channel='SHOP' THEN
    PERFORM notify_business_members(NEW.business_id,'ORDER_COMPLETED',NEW.reference);
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.reservation_expires_at IS NULL OR NEW.payment_status <> 'UNPAID' THEN
      PERFORM notify_business_members(NEW.business_id,'NEW_ORDER',NEW.reference);
    END IF;
  ELSE
    IF OLD.payment_status <> NEW.payment_status THEN
      PERFORM notify_business_members(NEW.business_id,'PAYMENT_'||NEW.payment_status,NEW.reference);
    END IF;
    IF OLD.order_status <> NEW.order_status
       AND (OLD.reservation_expires_at IS NULL OR OLD.payment_status NOT IN ('UNPAID','REJECTED')) THEN
      PERFORM notify_business_members(NEW.business_id,'ORDER_'||NEW.order_status,NEW.reference);
    END IF;
    IF OLD.fulfilment_status <> NEW.fulfilment_status THEN
      PERFORM notify_business_members(NEW.business_id,'FULFILMENT_'||NEW.fulfilment_status,NEW.reference);
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- Count the live holds of one phone number quickly when a new order arrives.
CREATE INDEX customer_order_open_hold_phone ON customer_order(business_id, crm_phone(phone))
    WHERE order_status='NEW' AND payment_status IN ('UNPAID','REJECTED')
      AND reservation_expires_at IS NOT NULL;

ALTER TABLE customer_order ADD COLUMN sales_channel varchar(8) NOT NULL DEFAULT 'ONLINE'
    CHECK (sales_channel IN ('ONLINE','SHOP'));
ALTER TABLE agent_profile ADD COLUMN sales_code varchar(15) GENERATED ALWAYS AS
    ('KB-' || upper(substr(replace(user_id::text,'-',''),1,12))) STORED UNIQUE;
CREATE TABLE shop_sale (
    business_id uuid NOT NULL REFERENCES business_account,
    order_id uuid NOT NULL UNIQUE,
    request_key uuid NOT NULL,
    request_hash char(64) NOT NULL,
    payment_method varchar(16) NOT NULL CHECK(payment_method IN ('CASH','MTN_MOMO','ORANGE_MONEY')),
    payment_reference varchar(120) NOT NULL,
    agent_code varchar(15),
    recorded_by uuid NOT NULL REFERENCES user_account,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(business_id,request_key),
    FOREIGN KEY(business_id,order_id) REFERENCES customer_order(business_id,id),
    CHECK(payment_method='CASH' OR length(trim(payment_reference))>0)
);
CREATE UNIQUE INDEX shop_sale_payment_reference ON shop_sale(business_id,payment_method,lower(payment_reference))
    WHERE payment_method<>'CASH';
ALTER TABLE order_status_event DROP CONSTRAINT ck_order_event_type;
ALTER TABLE order_status_event ADD CONSTRAINT ck_order_event_type CHECK(event_type IN ('ORDER','FULFILMENT','PAYMENT'));

CREATE OR REPLACE FUNCTION notify_order_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.sales_channel='SHOP' THEN
    PERFORM notify_business_members(NEW.business_id,'ORDER_COMPLETED',NEW.reference);
    RETURN NEW;
  END IF;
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

CREATE OR REPLACE VIEW crm_order AS
SELECT o.id,o.business_id,o.reference,contact.name,contact.phone,
       md5(jsonb_build_array(o.business_id,contact.phone,lower(regexp_replace(trim(contact.name),'[[:space:]]+',' ','g')),
            CASE WHEN contact.phone IS NULL THEN o.id END)::text)::uuid AS customer_id,
       o.created_at,o.order_status,o.total_amount,o.refunded_amount,
       CASE WHEN o.order_status='COMPLETED' AND o.payment_status='VERIFIED' AND o.total_amount>o.refunded_amount
            THEN coalesce((SELECT min(e.created_at) FROM order_status_event e WHERE e.order_id=o.id
              AND e.new_status IN ('COMPLETED','DELIVERED')),o.updated_at) END AS completed_at
FROM customer_order o LEFT JOIN customer_order_contact c ON c.order_id=o.id
CROSS JOIN LATERAL (SELECT coalesce(c.name,o.customer_name) AS name, crm_phone(coalesce(c.phone,o.phone)) AS phone) contact
WHERE o.sales_channel<>'SHOP' OR (nullif(trim(contact.name),'') IS NOT NULL AND contact.phone IS NOT NULL);

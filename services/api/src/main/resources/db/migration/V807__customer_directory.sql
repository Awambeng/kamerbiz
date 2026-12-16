-- Keep checkout evidence intact when an owner corrects the customer's directory entry.
CREATE TABLE customer_order_contact (
    order_id uuid PRIMARY KEY REFERENCES customer_order ON DELETE CASCADE,
    name varchar(160) NOT NULL,
    phone varchar(32) NOT NULL
);
CREATE FUNCTION crm_phone(value text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE WHEN n ~ '^[26][0-9]{8}$' THEN '237' || n
                WHEN n ~ '^([+]|00)[1-9][0-9]{7,14}$' THEN regexp_replace(n,'^([+]|00)','')
                WHEN n ~ '^[1-9][0-9]{9,14}$' THEN n END
    FROM (SELECT regexp_replace(trim(value),'[[:space:]().-]','','g') AS n) cleaned
$$;
CREATE VIEW crm_order AS
SELECT o.id,o.business_id,o.reference,contact.name,contact.phone,
       md5(jsonb_build_array(o.business_id,contact.phone,lower(regexp_replace(trim(contact.name),'[[:space:]]+',' ','g')),
            CASE WHEN contact.phone IS NULL THEN o.id END)::text)::uuid AS customer_id,
       o.created_at,o.order_status,o.total_amount,o.refunded_amount,
       CASE WHEN o.order_status='COMPLETED' AND o.payment_status='VERIFIED' AND o.total_amount>o.refunded_amount
            THEN coalesce((SELECT min(e.created_at) FROM order_status_event e WHERE e.order_id=o.id
              AND e.new_status IN ('COMPLETED','DELIVERED')),o.updated_at) END AS completed_at
FROM customer_order o LEFT JOIN customer_order_contact c ON c.order_id=o.id
CROSS JOIN LATERAL (SELECT coalesce(c.name,o.customer_name) AS name, crm_phone(coalesce(c.phone,o.phone)) AS phone) contact;

CREATE TABLE customer_contact_preference (
    business_id uuid NOT NULL REFERENCES business_account,
    phone varchar(15) NOT NULL,
    customer_id uuid NOT NULL,
    allowed boolean NOT NULL,
    source varchar(200) NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    actor_id uuid NOT NULL REFERENCES user_account,
    PRIMARY KEY(business_id,phone)
);
CREATE TABLE customer_follow_up (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES business_account,
    customer_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES user_account,
    phone varchar(15) NOT NULL,
    action varchar(16) NOT NULL CHECK(action IN ('CONTACTED','DISMISSED')),
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_follow_up_latest ON customer_follow_up(business_id,phone,recorded_at DESC);
ALTER TABLE business_account ADD COLUMN follow_up_days integer NOT NULL DEFAULT 30 CHECK(follow_up_days BETWEEN 1 AND 365);
CREATE VIEW crm_customer AS
WITH totals AS (
 SELECT business_id,customer_id,max(name) AS name,phone,count(completed_at) AS purchases,
        coalesce(sum(total_amount-refunded_amount) FILTER(WHERE completed_at IS NOT NULL),0) AS spend,
        max(completed_at) AS last_purchase
 FROM crm_order GROUP BY business_id,customer_id,phone
), contacts AS (
 SELECT t.*, count(*) OVER(PARTITION BY business_id,phone)>1 AS shared_phone FROM totals t
)
SELECT c.*,coalesce(p.allowed AND p.customer_id=c.customer_id,false) AS opted_in,
       p.source,p.recorded_at AS preference_at, f.last_action,b.follow_up_days,
       coalesce(p.allowed AND p.customer_id=c.customer_id AND NOT c.shared_phone
         AND c.last_purchase <= now()-make_interval(days=>b.follow_up_days)
         AND (f.last_action IS NULL OR f.last_action<=now()-make_interval(days=>b.follow_up_days)),false) AS due
FROM contacts c JOIN business_account b ON b.id=c.business_id
LEFT JOIN customer_contact_preference p ON p.business_id=c.business_id AND p.phone=c.phone
LEFT JOIN LATERAL (SELECT max(recorded_at) AS last_action FROM customer_follow_up
   WHERE business_id=c.business_id AND phone=c.phone) f ON true;

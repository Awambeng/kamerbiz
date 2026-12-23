-- Preserve old codes as aliases while giving every agent a memorable code.
ALTER TABLE agent_profile ALTER COLUMN sales_code DROP EXPRESSION;
ALTER TABLE agent_profile ALTER COLUMN sales_code SET DEFAULT ('KB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)));
ALTER TABLE agent_profile ADD COLUMN legacy_sales_code varchar(15) UNIQUE;
WITH names AS (
    SELECT a.user_id, upper(left(coalesce(nullif(regexp_replace(split_part(coalesce(u.display_name,''),' ',1),'[^a-zA-Z]','','g'),''),'AGENT'),8)) AS prefix,
           row_number() OVER (ORDER BY a.user_id) + 100000 AS suffix
    FROM agent_profile a JOIN user_account u ON u.id=a.user_id
)
UPDATE agent_profile a SET legacy_sales_code=a.sales_code,
    sales_code=n.prefix || '-' || n.suffix::text FROM names n WHERE n.user_id=a.user_id;
ALTER TABLE vendor_payment_method ADD COLUMN withdrawal_fee numeric(18,0) NOT NULL DEFAULT 0 CHECK (withdrawal_fee BETWEEN 0 AND 100000);
ALTER TABLE customer_order ADD COLUMN withdrawal_fee numeric(18,0) NOT NULL DEFAULT 0 CHECK (withdrawal_fee >= 0);
-- Proofs are private and scoped to the paying business and receiving agent.
CREATE TABLE agent_payout_evidence (
    payout_id uuid PRIMARY KEY REFERENCES agent_payout(id),
    content_type varchar(32) NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
    contents bytea NOT NULL CHECK (octet_length(contents) BETWEEN 1 AND 2097152),
    recorded_at timestamptz NOT NULL DEFAULT now()
);

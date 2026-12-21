ALTER TABLE customer_order ADD COLUMN public_status_key UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE;

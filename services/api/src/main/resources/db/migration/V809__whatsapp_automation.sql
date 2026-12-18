CREATE TABLE whatsapp_connection (
 business_id uuid PRIMARY KEY REFERENCES business_account,
 phone_id varchar(40) NOT NULL UNIQUE,
 account_id varchar(40) NOT NULL,
 token_cipher text NOT NULL,
 display_phone varchar(80) NOT NULL,
 order_template varchar(100) NOT NULL,
 follow_template varchar(100) NOT NULL,
 language varchar(12) NOT NULL,
 orders_enabled boolean NOT NULL DEFAULT false,
 follow_enabled boolean NOT NULL DEFAULT false,
 connected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE whatsapp_order_consent (
 order_id uuid PRIMARY KEY REFERENCES customer_order ON DELETE CASCADE,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE whatsapp_message (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES business_account,
 order_id uuid REFERENCES customer_order ON DELETE CASCADE,
 customer_id uuid,
 phone varchar(15) NOT NULL,
 kind varchar(16) NOT NULL CHECK(kind IN ('ORDER','FOLLOW_UP')),
 dedup_key text NOT NULL UNIQUE,
 status varchar(16) NOT NULL DEFAULT 'QUEUED' CHECK(status IN ('QUEUED','SENDING','SENT','DELIVERED','READ','FAILED','UNKNOWN','CANCELLED')),
 provider_id text UNIQUE,
 error_code varchar(80),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_queue ON whatsapp_message(created_at) WHERE status='QUEUED';
CREATE INDEX whatsapp_history ON whatsapp_message(business_id,created_at DESC,id);
ALTER TABLE whatsapp_message ADD COLUMN contact_recorded boolean NOT NULL DEFAULT false;
CREATE TABLE whatsapp_inbound_event (
 provider_id text PRIMARY KEY,
 received_at timestamptz NOT NULL DEFAULT now()
);

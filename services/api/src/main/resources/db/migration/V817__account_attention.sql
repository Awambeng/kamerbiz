CREATE TABLE account_attention_preference (
    user_id uuid PRIMARY KEY REFERENCES user_account(id) ON DELETE CASCADE,
    payment_reminders boolean NOT NULL DEFAULT true,
    weekly_summaries boolean NOT NULL DEFAULT true,
    revision integer NOT NULL DEFAULT 1
);
CREATE TABLE account_attention_notice (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES business_account(id),
    audience varchar(5) NOT NULL CHECK(audience IN ('OWNER','AGENT')),
    kind varchar(8) NOT NULL CHECK(kind IN ('REMINDER','WEEKLY')),
    stage varchar(8) NOT NULL CHECK(stage IN ('SOON','DUE','OVERDUE','SUMMARY')),
    period_on date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(user_id,business_id,audience,kind,period_on)
);
CREATE INDEX ix_attention_cadence ON account_attention_notice(user_id,business_id,audience,kind,stage,period_on DESC);

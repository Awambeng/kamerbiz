ALTER TABLE account_notification
    ADD COLUMN email_failure_at timestamptz,
    ADD COLUMN email_failure_kind varchar(16);
ALTER TABLE team_invitation
    ADD COLUMN email_status varchar(8) NOT NULL DEFAULT 'NONE' CHECK(email_status IN ('NONE','PENDING','SENT','FAILED')),
    ADD COLUMN email_sent_at timestamptz,
    ADD COLUMN email_failure_at timestamptz,
    ADD COLUMN email_failure_kind varchar(16);

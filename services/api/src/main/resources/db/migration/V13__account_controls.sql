ALTER TABLE user_account ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE','SUSPENDED','DELETION_REQUESTED'));
ALTER TABLE product ADD COLUMN moderated BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE platform_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES user_account(id),
    action VARCHAR(48) NOT NULL,
    target_id UUID NOT NULL,
    previous_value TEXT,
    new_value TEXT NOT NULL,
    reason VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_platform_audit_created ON platform_audit(created_at DESC,id);
CREATE TABLE account_notification (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    kind VARCHAR(64) NOT NULL,
    reference VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ
);
CREATE INDEX ix_account_notification_user ON account_notification(user_id,created_at DESC,id);

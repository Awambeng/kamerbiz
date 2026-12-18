ALTER TABLE agent_profile ADD COLUMN payout_name varchar(120);
CREATE INDEX idx_account_notification_unread
    ON account_notification (user_id) WHERE read_at IS NULL;

DROP TRIGGER audit_agent_payout_contact ON agent_profile;
CREATE TRIGGER audit_agent_payout_contact AFTER UPDATE OF payout_phone, payout_name ON agent_profile
    FOR EACH ROW WHEN (
        OLD.payout_phone IS DISTINCT FROM NEW.payout_phone
        OR OLD.payout_name IS DISTINCT FROM NEW.payout_name
    )
    EXECUTE FUNCTION audit_agent_payout_contact();

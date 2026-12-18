ALTER TABLE shop_verification ADD COLUMN retention_days integer NOT NULL DEFAULT 30 CHECK(retention_days BETWEEN 1 AND 90);
UPDATE shop_verification SET retention_days=greatest(1,least(90,round(extract(epoch from (delete_after-coalesce(reviewed_at,submitted_at)))/86400)))::integer;
ALTER TABLE verification_event ADD COLUMN application_revision integer NOT NULL DEFAULT 0;
CREATE INDEX ix_verification_review_views ON verification_event(business_id,actor_id,application_revision,reason) WHERE action='DOCUMENT_VIEWED';

CREATE TABLE shop_verification (
    business_id uuid PRIMARY KEY REFERENCES business_account(id),
    owner_id uuid NOT NULL REFERENCES user_account(id),
    legal_name varchar(150) NOT NULL,
    status varchar(24) NOT NULL CHECK(status IN ('PENDING','CHANGES_REQUESTED','VERIFIED','REVOKED')),
    revision integer NOT NULL DEFAULT 1,
    notice_version varchar(80) NOT NULL,
    test_only boolean NOT NULL,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz,
    reviewer_id uuid REFERENCES user_account(id),
    reason varchar(500) NOT NULL DEFAULT '',
    delete_after timestamptz NOT NULL,
    evidence_deleted_at timestamptz
);
CREATE TABLE verification_document (
    business_id uuid NOT NULL REFERENCES shop_verification(business_id),
    kind varchar(16) NOT NULL CHECK(kind IN ('ID_FRONT','ID_BACK','SHOP_PROOF')),
    encrypted_bytes bytea NOT NULL CHECK(octet_length(encrypted_bytes)<=5243000),
    PRIMARY KEY(business_id,kind)
);
CREATE TABLE verification_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES business_account(id),
    actor_id uuid REFERENCES user_account(id),
    action varchar(32) NOT NULL,
    status varchar(24) NOT NULL,
    reason varchar(500) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_verification_queue ON shop_verification(status,submitted_at,business_id);
CREATE INDEX ix_verification_expiry ON shop_verification(delete_after) WHERE evidence_deleted_at IS NULL;
CREATE INDEX ix_verification_history ON verification_event(business_id,created_at DESC,id);
CREATE FUNCTION invalidate_shop_verification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.name,NEW.phone,NEW.address,NEW.city,NEW.region,NEW.country)
       IS DISTINCT FROM (OLD.name,OLD.phone,OLD.address,OLD.city,OLD.region,OLD.country) THEN
      UPDATE shop_verification SET status='CHANGES_REQUESTED',revision=revision+1,
        reason='Shop identity details changed. Submit updated verification.'
        WHERE business_id=NEW.id AND status IN ('VERIFIED','PENDING');
      IF FOUND THEN
        INSERT INTO verification_event(business_id,action,status,reason)
          VALUES(NEW.id,'SHOP_DETAILS_CHANGED','CHANGES_REQUESTED','Shop identity details changed. Submit updated verification.');
      END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER invalidate_shop_verification AFTER UPDATE ON business_account
FOR EACH ROW EXECUTE FUNCTION invalidate_shop_verification();

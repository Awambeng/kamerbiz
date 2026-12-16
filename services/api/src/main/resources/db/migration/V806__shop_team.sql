ALTER TABLE business_membership
    ADD COLUMN refund_grant boolean NOT NULL DEFAULT false,
    ADD COLUMN export_grant boolean NOT NULL DEFAULT false;

CREATE TABLE team_invitation (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES business_account,
    email varchar(320) NOT NULL,
    role varchar(16) NOT NULL CHECK (role IN ('MANAGER','STAFF')),
    token_hash varchar(64) NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
    refund_grant boolean NOT NULL,
    export_grant boolean NOT NULL,
    closed_at timestamptz
);
CREATE UNIQUE INDEX team_invitation_pending ON team_invitation(business_id,email) WHERE closed_at IS NULL;
CREATE TABLE team_access_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES business_account,
    actor_id uuid NOT NULL REFERENCES user_account,
    action varchar(24) NOT NULL,
    target_id uuid NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now()
);

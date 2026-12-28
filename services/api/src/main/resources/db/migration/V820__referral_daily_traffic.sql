-- Historical lifetime counts cannot be assigned to dates reliably.
ALTER TABLE referral_link ADD COLUMN traffic_started_at timestamptz NOT NULL DEFAULT statement_timestamp();
CREATE TABLE referral_daily_traffic (
    token varchar(43) NOT NULL REFERENCES referral_link(token),
    day date NOT NULL,
    clicks bigint NOT NULL CHECK (clicks > 0),
    PRIMARY KEY (token, day)
);

CREATE TABLE agent_storefront (
    agent_id uuid PRIMARY KEY REFERENCES agent_profile(user_id),
    slug varchar(60) NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug)>=3),
    name varchar(120) NOT NULL,
    introduction varchar(500) NOT NULL DEFAULT '',
    published boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 1,
    photo bytea CHECK(photo IS NULL OR octet_length(photo)<=2097152),
    photo_revision integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE agent_storefront_product (
    agent_id uuid NOT NULL REFERENCES agent_storefront(agent_id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES product,
    position integer NOT NULL CHECK(position BETWEEN 0 AND 99),
    PRIMARY KEY(agent_id,product_id),
    UNIQUE(agent_id,position),
    FOREIGN KEY(agent_id,product_id) REFERENCES referral_link(agent_id,product_id)
);

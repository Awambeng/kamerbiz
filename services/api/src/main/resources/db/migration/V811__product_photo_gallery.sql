CREATE TABLE product_photo (
    product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    position integer NOT NULL CHECK(position >= 0 AND position < 9),
    image_url varchar(1000) NOT NULL,
    PRIMARY KEY(product_id,position)
);

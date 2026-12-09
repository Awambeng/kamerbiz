ALTER TABLE product ADD CONSTRAINT uq_product_business_id UNIQUE (business_id,id);
ALTER TABLE customer_order_item ADD COLUMN business_id UUID;
UPDATE customer_order_item i SET business_id = o.business_id
    FROM customer_order o WHERE o.id = i.order_id;

-- Derive the tenant for older API writers while applications roll forward.
CREATE FUNCTION fill_order_item_business() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.business_id IS NULL THEN
        SELECT business_id INTO NEW.business_id FROM customer_order WHERE id = NEW.order_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_item_business BEFORE INSERT ON customer_order_item
    FOR EACH ROW EXECUTE FUNCTION fill_order_item_business();

ALTER TABLE customer_order_item
    ALTER COLUMN business_id SET NOT NULL,
    ADD CONSTRAINT fk_order_item_order_business FOREIGN KEY (business_id,order_id)
        REFERENCES customer_order(business_id,id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_order_item_product_business FOREIGN KEY (business_id,product_id)
        REFERENCES product(business_id,id);

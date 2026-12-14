ALTER TABLE order_refund DROP CONSTRAINT order_refund_amount_check;
ALTER TABLE order_refund ADD CONSTRAINT ck_refund_or_return
    CHECK (amount >= 0 AND (amount > 0 OR returned_quantity > 0));

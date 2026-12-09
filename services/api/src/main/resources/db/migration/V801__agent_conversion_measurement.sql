-- Keep prior traffic in lifetime clicks. New clicks can be counted once across repeat orders.
ALTER TABLE referral_link ADD COLUMN measured_clicks bigint NOT NULL DEFAULT 0;
ALTER TABLE referral_attribution ADD COLUMN click_id uuid;
ALTER TABLE agent_commission ADD COLUMN click_id uuid;

CREATE INDEX ix_commission_link ON agent_commission(token);
CREATE INDEX ix_referral_link_product ON referral_link(product_id,agent_id);
CREATE INDEX ix_refund_order_item ON order_refund(order_item_id) WHERE order_item_id IS NOT NULL;

CREATE FUNCTION audit_product_promotion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE before_terms jsonb;
DECLARE after_terms jsonb;
BEGIN
    after_terms := jsonb_build_object('enabled',NEW.enabled,'kind',NEW.kind,'value',NEW.value,'conditions',NEW.conditions);
    IF TG_OP='UPDATE' THEN
        before_terms := jsonb_build_object('enabled',OLD.enabled,'kind',OLD.kind,'value',OLD.value,'conditions',OLD.conditions);
    END IF;
    IF before_terms IS DISTINCT FROM after_terms THEN
        INSERT INTO platform_audit(actor_id,action,target_id,previous_value,new_value,reason)
            VALUES(NEW.updated_by,'PRODUCT_PROMOTION',NEW.product_id,before_terms::text,after_terms::text,
                'Vendor configured agent terms.');
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER audit_promotion_terms AFTER INSERT OR UPDATE ON product_promotion
    FOR EACH ROW EXECUTE FUNCTION audit_product_promotion();

CREATE FUNCTION audit_agent_payout_contact() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO platform_audit(actor_id,action,target_id,new_value,reason)
        VALUES(NEW.user_id,'AGENT_PAYOUT_CONTACT',NEW.user_id,'UPDATED','Agent updated payout contact.');
    RETURN NEW;
END $$;
CREATE TRIGGER audit_agent_payout_contact AFTER UPDATE OF payout_phone ON agent_profile
    FOR EACH ROW WHEN (OLD.payout_phone IS DISTINCT FROM NEW.payout_phone)
    EXECUTE FUNCTION audit_agent_payout_contact();

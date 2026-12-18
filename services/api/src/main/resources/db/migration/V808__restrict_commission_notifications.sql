CREATE OR REPLACE FUNCTION notify_business_members(bid uuid, event_kind text, order_reference text)
RETURNS void LANGUAGE sql AS $$
    INSERT INTO account_notification(user_id,kind,reference)
        SELECT m.user_id,event_kind,order_reference
        FROM business_membership m JOIN user_account u ON u.id=m.user_id
        WHERE m.business_id=bid AND u.status='ACTIVE'
          AND (NOT starts_with(event_kind,'COMMISSION_') OR m.role='OWNER');
$$;

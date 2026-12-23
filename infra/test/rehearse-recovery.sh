#!/usr/bin/env bash
# Restore only synthetic pilot fixtures to a NEW database in the isolated stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
recovery_database="regression_recovery_$(date +%s)_${RANDOM}"
archive="/tmp/${recovery_database}.dump"
recovery_started=$(date +%s)
# Add an inert synthetic message so restore verifies populated WhatsApp tables.
infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d kamerbiz <<'SQL'
INSERT INTO whatsapp_order_consent(order_id)
    SELECT id FROM customer_order ORDER BY created_at,id LIMIT 1 ON CONFLICT DO NOTHING;
INSERT INTO whatsapp_message(business_id,order_id,phone,kind,dedup_key,status)
    SELECT business_id,id,'237677000000','ORDER','restore:'||id,'CANCELLED'
    FROM customer_order ORDER BY created_at,id LIMIT 1 ON CONFLICT DO NOTHING;
SQL
infra/test/stack.sh exec -T -e PGUSER=kamerbiz postgres bash -s -- kamerbiz "$archive" < infra/production/backup.sh
infra/test/stack.sh exec -T -e PGUSER=kamerbiz postgres bash -s -- "$archive" "$recovery_database" < infra/production/restore.sh

summary="SELECT 'orders',count(*),coalesce(sum(total_amount),0),coalesce(sum(refunded_amount),0) FROM customer_order
UNION ALL SELECT 'items',count(*),coalesce(sum(line_total),0),coalesce(sum(quantity),0) FROM customer_order_item
UNION ALL SELECT 'commissions',count(*),coalesce(sum(original_amount),0),coalesce(sum(amount),0) FROM agent_commission
UNION ALL SELECT 'payouts',count(*),coalesce(sum(amount),0),0 FROM agent_payout
UNION ALL SELECT 'payout_evidence',count(*),coalesce(sum(octet_length(contents)),0),0 FROM agent_payout_evidence
UNION ALL SELECT 'allocations',count(*),coalesce(sum(amount),0),0 FROM payout_item
UNION ALL SELECT 'members',count(*),count(*) FILTER (WHERE refund_grant),count(*) FILTER (WHERE export_grant) FROM business_membership
UNION ALL SELECT 'notification_email',count(*),count(email_sent_at),coalesce(sum(email_attempts),0) FROM account_notification
UNION ALL SELECT 'invitation_email',count(*),count(email_sent_at),count(email_failure_at) FROM team_invitation
UNION ALL SELECT 'email_retry_audit',count(*),0,0 FROM platform_audit WHERE action='EMAIL_RETRY'
UNION ALL SELECT 'invites',count(*),count(closed_at),0 FROM team_invitation
UNION ALL SELECT 'team_events',count(*),0,0 FROM team_access_event
UNION ALL SELECT 'contact_preferences',count(*),count(*) FILTER (WHERE allowed),0 FROM customer_contact_preference
UNION ALL SELECT 'follow_ups',count(*),count(*) FILTER (WHERE action='CONTACTED'),0 FROM customer_follow_up
UNION ALL SELECT 'customer_totals',count(*),coalesce(sum(purchases),0),coalesce(sum(spend),0) FROM crm_customer
UNION ALL SELECT 'whatsapp_messages',count(*),count(*) FILTER (WHERE status='DELIVERED'),count(*) FILTER (WHERE contact_recorded) FROM whatsapp_message
UNION ALL SELECT 'whatsapp_consent',count(*),0,0 FROM whatsapp_order_consent
UNION ALL SELECT 'payout_responses',count(*),count(*) FILTER (WHERE status='CONFIRMED'),count(*) FILTER (WHERE status='DISPUTED') FROM payout_response_event
UNION ALL SELECT 'payout_receipts',count(*),count(*) FILTER (WHERE receipt_status='CONFIRMED'),sum(receipt_revision) FROM agent_payout
UNION ALL SELECT 'commission_dates',count(*),count(payable_at),count(due_on) FROM agent_commission
UNION ALL SELECT 'shop_sales',count(*),count(*) FILTER (WHERE payment_method='CASH'),count(recorded_by) FROM shop_sale
UNION ALL SELECT 'agent_codes',count(*),count(distinct sales_code),0 FROM agent_profile
UNION ALL SELECT 'product_photos',count(*),count(distinct product_id),coalesce(sum(position),0) FROM product_photo
UNION ALL SELECT 'agent_storefronts',count(*),count(*) FILTER (WHERE published),coalesce(sum(revision),0) FROM agent_storefront
UNION ALL SELECT 'agent_storefront_products',count(*),count(distinct agent_id),coalesce(sum(position),0) FROM agent_storefront_product
UNION ALL SELECT 'agent_photos',count(photo),coalesce(sum(octet_length(photo)),0),coalesce(sum(photo_revision),0) FROM agent_storefront
UNION ALL SELECT 'attention_preferences',count(*),count(*) FILTER (WHERE payment_reminders),coalesce(sum(revision),0) FROM account_attention_preference
UNION ALL SELECT 'attention_notices',count(*),count(*) FILTER (WHERE kind='REMINDER'),count(*) FILTER (WHERE kind='WEEKLY') FROM account_attention_notice
UNION ALL SELECT 'attention_links',count(*),count(*) FILTER (WHERE n.user_id=a.user_id),0 FROM account_attention_notice a JOIN account_notification n ON n.reference=a.id::text AND n.kind IN ('COMMISSION_REMINDER','WEEKLY_SUMMARY')
UNION ALL SELECT 'verifications',count(*),count(*) FILTER (WHERE status='VERIFIED'),coalesce(sum(revision),0) FROM shop_verification
UNION ALL SELECT 'verification_documents',count(*),coalesce(sum(octet_length(encrypted_bytes)),0),0 FROM verification_document
UNION ALL SELECT 'verification_events',count(*),count(*) FILTER (WHERE action='DOCUMENT_VIEWED'),0 FROM verification_event
UNION ALL SELECT 'migrations',count(*),count(*) FILTER (WHERE success),0 FROM flyway_schema_history
ORDER BY 1"
original_summary=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d kamerbiz -Atc "$summary")
restored_summary=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d "$recovery_database" -Atc "$summary")
[[ "$original_summary" == "$restored_summary" ]] || {
    echo 'Restored financial or migration totals differ from the synthetic source.' >&2
    exit 1
}
photo_checksum="SELECT agent_id::text,md5(photo) FROM agent_storefront WHERE photo IS NOT NULL UNION ALL SELECT business_id::text||kind,md5(encrypted_bytes) FROM verification_document UNION ALL SELECT payout_id::text,md5(contents) FROM agent_payout_evidence ORDER BY 1"
original_photos=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d kamerbiz -Atc "$photo_checksum")
restored_photos=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d "$recovery_database" -Atc "$photo_checksum")
[[ "$original_photos" == "$restored_photos" ]] || {
    echo 'Restored photo, payout proof or encrypted verification checksums differ from the synthetic source.' >&2
    exit 1
}
echo "$restored_summary"
echo "KAMERBIZ_RECOVERY verified=true elapsed_seconds=$(( $(date +%s) - recovery_started ))"

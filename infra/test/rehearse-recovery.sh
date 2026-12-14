#!/usr/bin/env bash
# Restore only synthetic pilot fixtures to a NEW database in the isolated stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
recovery_database="regression_recovery_$(date +%s)_${RANDOM}"
archive="/tmp/${recovery_database}.dump"
recovery_started=$(date +%s)
infra/test/stack.sh exec -T -e PGUSER=kamerbiz postgres bash -s -- kamerbiz "$archive" < infra/production/backup.sh
infra/test/stack.sh exec -T -e PGUSER=kamerbiz postgres bash -s -- "$archive" "$recovery_database" < infra/production/restore.sh

summary="SELECT 'orders',count(*),coalesce(sum(total_amount),0),coalesce(sum(refunded_amount),0) FROM customer_order
UNION ALL SELECT 'items',count(*),coalesce(sum(line_total),0),coalesce(sum(quantity),0) FROM customer_order_item
UNION ALL SELECT 'commissions',count(*),coalesce(sum(original_amount),0),coalesce(sum(amount),0) FROM agent_commission
UNION ALL SELECT 'payouts',count(*),coalesce(sum(amount),0),0 FROM agent_payout
UNION ALL SELECT 'allocations',count(*),coalesce(sum(amount),0),0 FROM payout_item
UNION ALL SELECT 'migrations',count(*),count(*) FILTER (WHERE success),0 FROM flyway_schema_history
ORDER BY 1"
original_summary=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d kamerbiz -Atc "$summary")
restored_summary=$(infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d "$recovery_database" -Atc "$summary")
[[ "$original_summary" == "$restored_summary" ]] || {
    echo 'Restored financial or migration totals differ from the synthetic source.' >&2
    exit 1
}
echo "$restored_summary"
echo "KAMERBIZ_RECOVERY verified=true elapsed_seconds=$(( $(date +%s) - recovery_started ))"

#!/usr/bin/env bash
# Configure only the isolated synthetic realm; never the development/production realm.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ "${1:-}" == configure || "${1:-}" == verify || "${1:-}" == restore || "${1:-}" == expire || "${1:-}" == failed-alert || "${1:-}" == queued-alert ]]
if [[ "$1" == queued-alert ]]; then
  [[ "${2:-}" =~ ^mailowner-[a-f0-9]{8}@example\.invalid$ ]]
  infra/test/stack.sh exec -T postgres psql -X -qAt -v ON_ERROR_STOP=1 -v "recipient=$2" -U kamerbiz -d kamerbiz <<'SQL'
INSERT INTO account_notification(user_id,kind,reference)
  SELECT id,'PAYMENT_SUBMITTED','synthetic-email-retry'
  FROM user_account WHERE identity_issuer='http://localhost:18081/realms/kamerbiz'
    AND email=:'recipient' AND email_verified AND status='ACTIVE' RETURNING id;
SQL
  exit
fi
if [[ "$1" == failed-alert ]]; then
  [[ "${2:-}" =~ ^mailowner-[a-f0-9]{8}@example\.invalid$ ]]
  infra/test/stack.sh exec -T postgres psql -X -qAt -v ON_ERROR_STOP=1 -v "recipient=$2" -U kamerbiz -d kamerbiz <<'SQL'
INSERT INTO account_notification(user_id,kind,reference,email_attempts,email_failure_kind,email_failure_at)
  SELECT id,'NEW_ORDER','synthetic-email-retry',8,'TRANSPORT',now()
  FROM user_account WHERE identity_issuer='http://localhost:18081/realms/kamerbiz'
    AND email=:'recipient' AND email_verified AND status='ACTIVE' RETURNING id;
SQL
  exit
fi
infra/test/stack.sh exec -T keycloak bash -s -- "$1" <<'SH'
set -euo pipefail
cfg=$(mktemp)
trap 'rm -f "$cfg"' EXIT
/opt/keycloak/bin/kcadm.sh config credentials --config "$cfg" --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
if [[ "$1" == configure ]]; then
  /opt/keycloak/bin/kcadm.sh update realms/kamerbiz --config "$cfg" -s verifyEmail=false -s actionTokenGeneratedByUserLifespan=300 \
    -s 'smtpServer={"host":"mailpit","port":"1025","from":"accounts@kamerbiz.test","fromDisplayName":"KamerBiz","auth":"false","ssl":"false","starttls":"false"}' >/dev/null
elif [[ "$1" == expire ]]; then
  /opt/keycloak/bin/kcadm.sh update realms/kamerbiz --config "$cfg" -s actionTokenGeneratedByUserLifespan=1 >/dev/null
else
  /opt/keycloak/bin/kcadm.sh update realms/kamerbiz --config "$cfg" -s "verifyEmail=$([[ "$1" == verify ]] && echo true || echo false)" -s actionTokenGeneratedByUserLifespan=300 >/dev/null
fi
SH
if [[ "$1" == configure ]]; then
  # Previous synthetic runs must not delay fresh delivery assertions behind their backlog.
  infra/test/stack.sh exec -T postgres psql -X -v ON_ERROR_STOP=1 -U kamerbiz -d kamerbiz -c "update account_notification set email_next_attempt=now()+interval '1 day' where email_sent_at is null" >/dev/null
fi

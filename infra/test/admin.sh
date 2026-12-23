#!/usr/bin/env bash
# Bootstrap only the synthetic test realm account, inside the isolated stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
subject=$(infra/test/stack.sh exec -T keycloak bash -ec '
  cfg=$(mktemp); trap '\''rm -f "$cfg"'\'' EXIT
  /opt/keycloak/bin/kcadm.sh config credentials --config "$cfg" --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
  /opt/keycloak/bin/kcadm.sh update realms/kamerbiz --config "$cfg" \
    -s loginTheme=kamerbiz -s emailTheme=kamerbiz -s internationalizationEnabled=true \
    -s '"'"'supportedLocales=["en","fr"]'"'"' -s defaultLocale=en >/dev/null
  client=$(/opt/keycloak/bin/kcadm.sh get clients --config "$cfg" -r kamerbiz -q clientId=kamerbiz-web --fields id --format csv --noquotes | tr -d "\r" | sed "/^id$/d")
  [[ "$client" =~ ^[[:xdigit:]-]{36}$ ]]
  /opt/keycloak/bin/kcadm.sh update "clients/$client" --config "$cfg" -r kamerbiz -s baseUrl=http://localhost:15173/ >/dev/null
  account=$(/opt/keycloak/bin/kcadm.sh get clients --config "$cfg" -r kamerbiz -q clientId=account --fields id --format csv --noquotes | tr -d "\r" | sed "/^id$/d")
  /opt/keycloak/bin/kcadm.sh get "clients/$account/roles/view-profile" --config "$cfg" -r kamerbiz > /tmp/pilot-view-role.json
  sed -i "1s/^/[/; \$s/\$/]/" /tmp/pilot-view-role.json
  /opt/keycloak/bin/kcadm.sh create "clients/$client/scope-mappings/clients/$account" --config "$cfg" -r kamerbiz -f /tmp/pilot-view-role.json >/dev/null
  /opt/keycloak/bin/kcadm.sh update authentication/required-actions/UPDATE_EMAIL --config "$cfg" -r kamerbiz -s enabled=true >/dev/null
  /opt/keycloak/bin/kcadm.sh get users --config "$cfg" -r kamerbiz -q username=test-user -q exact=true --fields id --format csv --noquotes
' | tr -d '\r' | sed '/^id$/d')
[[ "$subject" =~ ^[[:xdigit:]-]{36}$ ]]
args=(-X -v ON_ERROR_STOP=1 -v "subject=$subject")
if [[ -v PILOT_ADMIN_DATABASE ]]; then
  [[ "$PILOT_ADMIN_DATABASE" == pilot_browser && "$PGHOST" == 127.0.0.1 ]]
  sql=(psql -d "$PILOT_ADMIN_DATABASE")
else
  sql=(infra/test/stack.sh exec -T postgres psql -U kamerbiz -d kamerbiz)
fi
"${sql[@]}" "${args[@]}" <<'SQL'
WITH fixture AS (
    INSERT INTO user_account(id,identity_issuer,identity_subject,created_at,updated_at)
    VALUES(gen_random_uuid(),'http://localhost:18081/realms/kamerbiz',:'subject',now(),now())
    ON CONFLICT (identity_issuer,identity_subject) DO UPDATE SET updated_at=now() RETURNING id
)
INSERT INTO user_platform_role(id,user_id,role)
    SELECT gen_random_uuid(),id,'PLATFORM_ADMIN' FROM fixture ON CONFLICT DO NOTHING;
INSERT INTO user_platform_role(id,user_id,role)
    SELECT gen_random_uuid(),id,'IDENTITY_REVIEWER' FROM user_account
    WHERE identity_issuer='http://localhost:18081/realms/kamerbiz' AND identity_subject=:'subject'
    ON CONFLICT DO NOTHING;
SQL

#!/usr/bin/env bash
# Enable/disable only a synthetic broker in the isolated test realm.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ "${1:-}" == enable || "${1:-}" == disable ]]
infra/test/stack.sh exec -T keycloak bash -s -- "$1" <<'SH'
set -euo pipefail
cfg=$(mktemp)
provider=$(mktemp)
trap 'rm -f "$cfg" "$provider"' EXIT
/opt/keycloak/bin/kcadm.sh config credentials --config "$cfg" --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
if [[ "$1" == disable ]]; then
 /opt/keycloak/bin/kcadm.sh update identity-provider/instances/google -r kamerbiz --config "$cfg" -s enabled=false >/dev/null 2>&1 || true
 exit
fi
/opt/keycloak/bin/kcadm.sh delete identity-provider/instances/google -r kamerbiz --config "$cfg" >/dev/null 2>&1 || true
cat > "$provider" <<'JSON'
{"alias":"google","providerId":"oidc","displayName":"Google","enabled":true,"trustEmail":false,"storeToken":false,"firstBrokerLoginFlowAlias":"first broker login","config":{"clientId":"kamerbiz-fixture","clientSecret":"synthetic-only","authorizationUrl":"http://localhost:18999/auth","tokenUrl":"http://identity-fixture:18999/token","userInfoUrl":"http://identity-fixture:18999/userinfo","jwksUrl":"http://identity-fixture:18999/jwks","issuer":"http://localhost:18999","useJwksUrl":"true","validateSignature":"true","defaultScope":"openid email profile","syncMode":"IMPORT"}}
JSON
/opt/keycloak/bin/kcadm.sh create identity-provider/instances -r kamerbiz --config "$cfg" -f "$provider" >/dev/null
SH

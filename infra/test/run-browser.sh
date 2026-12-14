#!/usr/bin/env bash
# Start local application processes against dedicated compose dependencies.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p target/pilot-test
infra/test/stack.sh up -d --wait postgres minio keycloak
infra/test/stack.sh run --rm minio-init
export DB_URL=jdbc:postgresql://127.0.0.1:25434/kamerbiz
export S3_ENDPOINT=http://127.0.0.1:29000 S3_PUBLIC_BASE_URL=http://localhost:29000/kamerbiz-products
export KEYCLOAK_ISSUER_URI=http://localhost:18081/realms/kamerbiz
export KEYCLOAK_JWK_SET_URI=$KEYCLOAK_ISSUER_URI/protocol/openid-connect/certs
export WEB_ORIGIN=http://localhost:15173 SERVER_PORT=18080
export VITE_API_PROXY_TARGET=http://127.0.0.1:18080 VITE_KEYCLOAK_URL=http://localhost:18081 VITE_KEYCLOAK_REALM=kamerbiz VITE_KEYCLOAK_CLIENT_ID=kamerbiz-web
mvn -B --no-transfer-progress -f services/api/pom.xml -Dmaven.test.skip=true package
java -jar services/api/target/kamerbiz-api-0.1.0-SNAPSHOT.jar >target/pilot-test/api.log 2>&1 &
api_pid=$!
web_pid=
cleanup() {
    result=$?
    kill "$api_pid" ${web_pid:+"$web_pid"} 2>/dev/null || true
    if [[ "$result" -ne 0 ]]; then
        tail -n 80 target/pilot-test/api.log target/pilot-test/web.log >&2 || true
    fi
    exit "$result"
}
trap cleanup EXIT
(cd apps/web && npm run build)
(cd apps/web && exec ./node_modules/.bin/vite preview --host localhost --port 15173 --strictPort) >target/pilot-test/web.log 2>&1 &
web_pid=$!
for url in "$KEYCLOAK_ISSUER_URI/.well-known/openid-configuration" http://localhost:18080/actuator/health/readiness "$WEB_ORIGIN"; do
    curl -fsS --retry 60 --retry-all-errors --retry-delay 2 --max-time 5 "$url" -o /dev/null
done
infra/test/admin.sh
export E2E_ADMIN_EMAIL=test-user@kamerbiz.local E2E_ADMIN_PASSWORD=TestUser123!
(cd apps/web && npx --no-install playwright test)
if [[ "${RUN_COMMERCE_WORKLOAD:-false}" == true ]]; then
    mvn -B --no-transfer-progress -f services/api/pom.xml -Dtest=CommerceWorkloadIT test
    bash infra/test/rehearse-recovery.sh
fi

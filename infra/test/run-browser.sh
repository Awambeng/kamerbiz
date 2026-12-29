#!/usr/bin/env bash
# Start local application processes against dedicated compose dependencies.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p target/pilot-test
infra/test/stack.sh up -d --wait postgres minio keycloak identity-fixture mailpit
infra/test/stack.sh run --rm minio-init
# Verification tests use a fixed synthetic-only key; never use this key outside this stack.
export APP_VERIFICATION_MODE=TEST APP_VERIFICATION_NOTICE_VERSION=synthetic-v1
export APP_VERIFICATION_REQUIRE_APPROVED_FOR_PROMOTION=false
export APP_VERIFICATION_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
export APP_ATTENTION_ENABLED=true APP_ATTENTION_DELAY_MS=1000 APP_ATTENTION_INITIAL_DELAY_MS=1000 APP_ATTENTION_START_HOUR=0
export APP_NOTIFICATIONS_EMAIL_ENABLED=true APP_NOTIFICATIONS_SENDER=notifications@kamerbiz.test
export SMTP_HOST=localhost SMTP_PORT=11025 SMTP_AUTH=false SMTP_STARTTLS=false
export APP_NOTIFICATIONS_EMAIL_DELAY=200 APP_NOTIFICATIONS_RETRY_BASE_SECONDS=1
export DB_URL=jdbc:postgresql://127.0.0.1:25434/kamerbiz
export S3_ENDPOINT=http://127.0.0.1:29000 S3_PUBLIC_BASE_URL=http://localhost:29000/kamerbiz-products
export KEYCLOAK_ISSUER_URI=http://localhost:18081/realms/kamerbiz
export KEYCLOAK_JWK_SET_URI=$KEYCLOAK_ISSUER_URI/protocol/openid-connect/certs
export WEB_ORIGIN=http://localhost:15173 SERVER_PORT=18080
export E2E_BASE_URL=$WEB_ORIGIN
export VITE_API_PROXY_TARGET=http://127.0.0.1:18080 VITE_KEYCLOAK_URL=http://localhost:18081 VITE_KEYCLOAK_REALM=kamerbiz VITE_KEYCLOAK_CLIENT_ID=kamerbiz-web
# Recheck cached missing artifacts and retry transient repository HTTP errors.
# Dependency downloads may retry; workload/test executions never do.
browser_maven_args=(-B -U --no-transfer-progress -f services/api/pom.xml
    -Daether.transport.http.retryHandler.count=5
    -Daether.transport.http.retryHandler.interval=10000
    -Daether.transport.http.retryHandler.intervalMax=30000)
mvn "${browser_maven_args[@]}" -Dmaven.test.skip=true package
java -jar services/api/target/kamerbiz-api-0.1.0-SNAPSHOT.jar >target/pilot-test/api.log 2>&1 &
api_pid=$!
web_pid=
cleanup() {
    result=$?
    bash infra/test/email-fixture.sh restore >/dev/null 2>&1 || true
    curl -fsS -X PUT -H "Content-Type: application/json" -d '{}' http://localhost:18025/api/v1/chaos >/dev/null 2>&1 || true
    bash infra/test/google-fixture.sh disable >/dev/null 2>&1 || true
    kill "$api_pid" ${web_pid:+"$web_pid"} 2>/dev/null || true
    if [[ "$result" -ne 0 ]]; then
        tail -n 80 target/pilot-test/api.log target/pilot-test/web.log >&2 || true
    fi
    exit "$result"
}
trap cleanup EXIT
(cd apps/web && npm run build)
(cd apps/web && exec ./node_modules/.bin/vite preview --host localhost --port 15173 --strictPort --bypass-lock) >target/pilot-test/web.log 2>&1 &
web_pid=$!
for url in "$KEYCLOAK_ISSUER_URI/.well-known/openid-configuration" http://localhost:18080/actuator/health/readiness "$WEB_ORIGIN"; do
    curl -fsS --retry 60 --retry-all-errors --retry-delay 2 --max-time 5 "$url" -o /dev/null
done
infra/test/admin.sh
bash infra/test/email-fixture.sh configure
curl -fsS -X PUT -H "Content-Type: application/json" -d '{}' http://localhost:18025/api/v1/chaos >/dev/null
bash infra/test/google-fixture.sh disable
export E2E_ADMIN_EMAIL=test-user@kamerbiz.local E2E_ADMIN_PASSWORD=TestUser123!
(cd apps/web && npx --no-install playwright test "$@")
if [[ "${RUN_COMMERCE_WORKLOAD:-false}" == true ]]; then
    # Freeze background email/reminder writes before the backup comparison.
    kill "$api_pid"
    wait "$api_pid" 2>/dev/null || true
    api_pid=
    APP_ATTENTION_ENABLED=false APP_NOTIFICATIONS_EMAIL_ENABLED=false mvn "${browser_maven_args[@]}" -Dtest=CommerceWorkloadIT test
    bash infra/test/rehearse-recovery.sh
fi

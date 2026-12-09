#!/usr/bin/env bash
# Isolated synthetic stack. All volumes and ports are independent of development.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
runtime="$root/target/pilot-test"
mkdir -p "$runtime"
sed 's|http://localhost:5173|http://localhost:15173|g' infra/keycloak/kamerbiz-realm.json > "$runtime/realm.json"
docker compose --project-directory "$root" --env-file /dev/null -p kamerbiz-pilot-test -f docker-compose.yml -f infra/test/compose.yml "$@"

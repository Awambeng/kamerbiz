#!/usr/bin/env bash
# Temporary public access with an ngrok tunnel (no reverse proxy).
#
#   infra/ngrok/ngrok-tunnel.sh up     start an ngrok link and switch the stack to it
#   infra/ngrok/ngrok-tunnel.sh down   stop the tunnel and switch back to localhost
#
# Ngrok needs a free account and an authtoken from
# https://dashboard.ngrok.com/get-started/your-authtoken . Add it to the root
# .env file (gitignored):
#   NGROK_AUTHTOKEN=<token>
# Optional static domain:
#   NGROK_URL=https://<your-domain>.ngrok-free.app
# Without NGROK_URL, ngrok assigns a random link on each start.
#
# The tunnel points at the Vite server on port 5173. Vite proxies /api to the
# API (8080), /realms and /resources to Keycloak (8081), and /kamerbiz-products
# to MinIO (9000), so one public URL serves the whole app.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

ENV_FILE="$ROOT/.env"
LOG_DIR="$ROOT/target"
TUNNEL_LOG="$LOG_DIR/ngrok-tunnel.log"
TUNNEL_PID="$LOG_DIR/ngrok-tunnel.pid"
TUNNEL_HOST_FILE="$LOG_DIR/ngrok-tunnel.host"
NGROK="${NGROK:-$HOME/.local/bin/ngrok}"

LOCAL_IDP="http://localhost:8081"
LOCAL_ISSUER="http://localhost:8081/realms/kamerbiz"
LOCAL_WEB="http://localhost:5173"
LOCAL_S3="http://localhost:9000/kamerbiz-products"
S3_PATH="kamerbiz-products"
TUNNEL_HOST_RE="^https?://[^/]*\\.(trycloudflare\\.com|ngrok-free\\.app|ngrok\\.app|ngrok\\.io|duckdns\\.org)(/|\$)"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi
set -a
. "$ENV_FILE"
set +a

mkdir -p "$LOG_DIR"

log() { printf '%s\n' "$*"; }

wait_http() { # label url expected_code timeout_seconds
  local label=$1 url=$2 want=$3 timeout=${4:-90} i code=""
  for ((i = 0; i < timeout; i++)); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$url" || true)
    if [ "$code" = "$want" ]; then
      log "  $label ready"
      return 0
    fi
    sleep 1
  done
  echo "  $label did not become ready at $url (last status: ${code:-none})" >&2
  return 1
}

port_pids() {
  ss -ltnp "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u
}

stop_port() { # port
  local port=$1 p pp i
  for p in $(port_pids "$port"); do
    pp=$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ' || true)
    if [ -n "${pp:-}" ] && [ "$pp" != "1" ]; then
      case "$(ps -o comm= -p "$pp" 2>/dev/null | tr -d ' ')" in
        java | mvn | npm | sh | node) kill "$pp" 2>/dev/null || true ;;
      esac
    fi
    kill "$p" 2>/dev/null || true
  done
  for ((i = 0; i < 20; i++)); do
    [ -z "$(port_pids "$port")" ] && return 0
    sleep 0.5
  done
  for p in $(port_pids "$port"); do kill -9 "$p" 2>/dev/null || true; done
  sleep 0.5
}

start_api() { # issuer_uri web_origin s3_public_base_url
  local issuer=$1 origin=$2 s3base=$3
  (
    cd "$ROOT/services/api"
    env KEYCLOAK_ISSUER_URI="$issuer" WEB_ORIGIN="$origin" S3_PUBLIC_BASE_URL="$s3base" \
      setsid nohup mvn -B spring-boot:run >"$LOG_DIR/remote-api.log" 2>&1 </dev/null &
  )
  wait_http "API" "http://127.0.0.1:8080/api/v1/health" 200 120
}

stop_web() {
  stop_port 5173
  pkill -f 'npm run dev -- --host 0.0.0.0' 2>/dev/null || true
  pkill -f 'vite preview --outDir' 2>/dev/null || true
}

start_web_dev() { # keycloak_url
  local keycloak_url=$1
  (
    cd "$ROOT/apps/web"
    env VITE_KEYCLOAK_URL="$keycloak_url" \
      setsid nohup npm run dev -- --host 0.0.0.0 >"$LOG_DIR/remote-web.log" 2>&1 </dev/null &
  )
  wait_http "Web" "http://127.0.0.1:5173/" 200 90
}

start_web_tunnel() {
  # A production build loads much faster than the dev bundle over a tunnel.
  local dist="node_modules/.vite-tunnel-dist"
  log "  Building web app for tunnel mode..."
  (
    cd "$ROOT/apps/web"
    env VITE_KEYCLOAK_URL=/ npx vite build --outDir "$dist" --emptyOutDir >"$LOG_DIR/remote-web-build.log" 2>&1
  )
  (
    cd "$ROOT/apps/web"
    env VITE_KEYCLOAK_URL=/ \
      setsid nohup npx vite preview --outDir "$dist" --host 0.0.0.0 --port 5173 --strictPort >"$LOG_DIR/remote-web.log" 2>&1 </dev/null &
  )
  wait_http "Web" "http://127.0.0.1:5173/" 200 90
}

start_keycloak() { # public_hostname_url (localhost or https://tunnel)
  local host_url=$1 want="$1/realms/kamerbiz" host=${1#https://} i res issuer=""
  docker compose \
    -f "$ROOT/docker-compose.yml" \
    -f "$ROOT/infra/ngrok/keycloak.override.yml" \
    up -d --force-recreate keycloak >/dev/null
  for ((i = 0; i < 120; i++)); do
    if [[ "$host_url" == https://* ]]; then
      res=$(curl -s --max-time 3 -H 'X-Forwarded-Proto: https' -H "X-Forwarded-Host: $host" \
        "http://127.0.0.1:8081/realms/kamerbiz/.well-known/openid-configuration" || true)
    else
      res=$(curl -s --max-time 3 "http://127.0.0.1:8081/realms/kamerbiz/.well-known/openid-configuration" || true)
    fi
    issuer=$(printf '%s' "$res" | jq -r '.issuer // empty' 2>/dev/null || true)
    if [ "$issuer" = "$want" ]; then
      log "  Keycloak ready"
      return 0
    fi
    sleep 1
  done
  echo "  Keycloak did not start with issuer $want" >&2
  return 1
}

update_client_uris() { # up|down [tunnel_origin]
  local mode=$1 origin=${2:-} token client_id client_json new_json put_code
  token=$(curl -s --max-time 15 -X POST "http://127.0.0.1:8081/realms/master/protocol/openid-connect/token" \
    --data-urlencode "grant_type=password" \
    --data-urlencode "client_id=admin-cli" \
    --data-urlencode "username=${KEYCLOAK_ADMIN:-local-admin}" \
    --data-urlencode "password=${KEYCLOAK_ADMIN_PASSWORD:-local-only-change-me}" | jq -r '.access_token // empty')
  if [ -z "$token" ]; then
    echo "  Could not get a Keycloak admin token" >&2
    return 1
  fi
  client_id=$(curl -s --max-time 15 -H "Authorization: Bearer $token" \
    "http://127.0.0.1:8081/admin/realms/kamerbiz/clients?clientId=kamerbiz-web" | jq -r '.[0].id // empty')
  if [ -z "$client_id" ]; then
    echo "  Keycloak client kamerbiz-web not found" >&2
    return 1
  fi
  client_json=$(curl -s --max-time 15 -H "Authorization: Bearer $token" \
    "http://127.0.0.1:8081/admin/realms/kamerbiz/clients/$client_id")
  if [ "$mode" = "up" ]; then
    new_json=$(jq --arg origin "$origin" --arg re "$TUNNEL_HOST_RE" '
      .baseUrl = ($origin + "/")
      | .redirectUris = (((.redirectUris // []) | map(select(test($re) | not))) + [$origin + "/*"])
      | .webOrigins = (((.webOrigins // []) | map(select(test($re) | not))) + [$origin])
      | .attributes["post.logout.redirect.uris"] = ((((.attributes["post.logout.redirect.uris"] // "")
          | split("##") | map(select(length > 0 and (test($re) | not)))) + [$origin + "/*"]) | join("##"))
    ' <<<"$client_json")
  else
    new_json=$(jq --arg re "$TUNNEL_HOST_RE" '
      .baseUrl = "http://localhost:5173/"
      | .redirectUris = ((.redirectUris // []) | map(select(test($re) | not)))
      | .webOrigins = ((.webOrigins // []) | map(select(test($re) | not)))
      | .attributes["post.logout.redirect.uris"] = ((.attributes["post.logout.redirect.uris"] // "")
          | split("##") | map(select(length > 0 and (test($re) | not))) | join("##"))
    ' <<<"$client_json")
  fi
  put_code=$(curl -s -o /tmp/kc-client-put.out -w '%{http_code}' --max-time 15 \
    -X PUT "http://127.0.0.1:8081/admin/realms/kamerbiz/clients/$client_id" \
    -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -d "$new_json")
  if [ "$put_code" != "204" ]; then
    echo "  Keycloak client update failed (HTTP $put_code): $(cat /tmp/kc-client-put.out)" >&2
    return 1
  fi
  log "  Keycloak client URIs updated"
}

update_image_urls() { # new_s3_public_base_url
  local new_base=$1
  docker exec -i kamerbiz-postgres psql -U kamerbiz -d kamerbiz -v ON_ERROR_STOP=1 -q <<SQL
BEGIN;
UPDATE product
SET image_url = regexp_replace(image_url, '^https?://[^/]+/${S3_PATH}/', '${new_base}/')
WHERE image_url ~ '^https?://(localhost:9000|127\\.0\\.0\\.1:9000|kamerbiz-backend\\.duckdns\\.org|[a-z0-9.-]+\\.(trycloudflare\\.com|ngrok-free\\.app|ngrok\\.app|ngrok\\.io))/${S3_PATH}/'
  AND image_url NOT LIKE '${new_base}/%';
UPDATE product_photo
SET image_url = regexp_replace(image_url, '^https?://[^/]+/${S3_PATH}/', '${new_base}/')
WHERE image_url ~ '^https?://(localhost:9000|127\\.0\\.0\\.1:9000|kamerbiz-backend\\.duckdns\\.org|[a-z0-9.-]+\\.(trycloudflare\\.com|ngrok-free\\.app|ngrok\\.app|ngrok\\.io))/${S3_PATH}/'
  AND image_url NOT LIKE '${new_base}/%';
UPDATE product_image_cleanup
SET image_url = regexp_replace(image_url, '^https?://[^/]+/${S3_PATH}/', '${new_base}/')
WHERE image_url ~ '^https?://(localhost:9000|127\\.0\\.0\\.1:9000|kamerbiz-backend\\.duckdns\\.org|[a-z0-9.-]+\\.(trycloudflare\\.com|ngrok-free\\.app|ngrok\\.app|ngrok\\.io))/${S3_PATH}/'
  AND image_url NOT LIKE '${new_base}/%';
COMMIT;
SQL
  log "  Stored image URLs now use $new_base"
}

move_owner_accounts() { # new_issuer old_issuer_sql_regex
  local new_issuer=$1 old_regex=$2
  if ! docker exec -i kamerbiz-postgres psql -U kamerbiz -d kamerbiz -v ON_ERROR_STOP=1 -q <<SQL
BEGIN;
DELETE FROM user_account n
WHERE n.identity_issuer = '${new_issuer}'
  AND n.email IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM user_account o
    WHERE o.identity_subject = n.identity_subject
      AND o.email = n.email
      AND o.identity_issuer ~ '${old_regex}'
  )
  AND NOT EXISTS (SELECT 1 FROM business_membership m WHERE m.user_id = n.id);
UPDATE user_account u
SET identity_issuer = '${new_issuer}'
WHERE u.identity_issuer ~ '${old_regex}'
  AND u.identity_issuer <> '${new_issuer}'
  AND EXISTS (SELECT 1 FROM business_membership m WHERE m.user_id = u.id)
  AND NOT EXISTS (
    SELECT 1 FROM user_account x
    WHERE x.identity_issuer = '${new_issuer}'
      AND x.identity_subject = u.identity_subject
  );
COMMIT;
SQL
  then
    echo "  Could not move store owner accounts (is the database running?)" >&2
  else
    log "  Store owner sign-in accounts now use $new_issuer"
  fi
}

stop_tunnel() {
  if [ -f "$TUNNEL_PID" ]; then
    local pid
    pid=$(cat "$TUNNEL_PID")
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      sleep 1
      kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$TUNNEL_PID"
  fi
}

start_tunnel() {
  if [ ! -x "$NGROK" ]; then
    echo "ngrok not found at $NGROK. Install it or set NGROK=/path/to/ngrok." >&2
    exit 1
  fi
  if [ -n "${NGROK_AUTHTOKEN:-}" ]; then
    "$NGROK" config add-authtoken "$NGROK_AUTHTOKEN" >/dev/null
  fi
  if [ ! -f "$HOME/.config/ngrok/ngrok.yml" ] && [ ! -f "$HOME/.ngrok2/ngrok.yml" ]; then
    echo "Ngrok is not signed in. Put NGROK_AUTHTOKEN=<token> in $ENV_FILE." >&2
    echo "Get your token at https://dashboard.ngrok.com/get-started/your-authtoken" >&2
    exit 1
  fi
  stop_tunnel
  rm -f "$TUNNEL_HOST_FILE" "$TUNNEL_LOG"
  local args=(http 5173 --log stdout --log-format logfmt --log-level info)
  if [ -n "${NGROK_URL:-}" ]; then
    args+=(--url "$NGROK_URL")
  fi
  setsid nohup "$NGROK" "${args[@]}" >"$TUNNEL_LOG" 2>&1 </dev/null &
  echo $! >"$TUNNEL_PID"
  local i host=""
  for ((i = 0; i < 40; i++)); do
    host=$(curl -s --max-time 2 http://127.0.0.1:4040/api/tunnels 2>/dev/null |
      jq -r '[.tunnels[]? | select(.proto == "https") | .public_url][0] // empty' 2>/dev/null || true)
    if [ -z "$host" ]; then
      host=$(grep -Eo 'url=https://[a-z0-9.-]+\.(ngrok-free\.app|ngrok\.app|ngrok\.io)' "$TUNNEL_LOG" |
        head -1 | sed 's/^url=//' || true)
    fi
    [ -n "$host" ] && break
    sleep 1
  done
  if [ -z "$host" ]; then
    echo "Ngrok tunnel did not start. See $TUNNEL_LOG" >&2
    exit 1
  fi
  printf '%s\n' "$host" >"$TUNNEL_HOST_FILE"
  printf '%s\n' "$host"
}

cmd_up() {
  log "Starting ngrok tunnel..."
  local origin
  origin=$(start_tunnel)
  log "Tunnel URL: $origin"

  log "Starting Keycloak..."
  start_keycloak "$origin"
  update_client_uris up "$origin"

  log "Restarting API..."
  stop_port 8080
  start_api "$origin/realms/kamerbiz" "$origin" "$origin/$S3_PATH"
  update_image_urls "$origin/$S3_PATH"
  move_owner_accounts "$origin/realms/kamerbiz" \
    '^https?://(localhost:8081|127\.0\.0\.1:8081|kamerbiz-idp\.duckdns\.org|[a-z0-9-]+\.(trycloudflare\.com|ngrok-free\.app|ngrok\.app|ngrok\.io))/realms/kamerbiz$'

  log "Restarting web server..."
  stop_web
  start_web_tunnel

  wait_http "Public link" "$origin/" 200 30 || true
  log ""
  log "Ngrok tunnel is up: $origin"
  log "This link works only while ngrok and the local dev stack stay running."
  log "Run 'infra/ngrok/ngrok-tunnel.sh down' to return to localhost."
}

cmd_down() {
  log "Stopping ngrok tunnel..."
  stop_tunnel

  log "Restoring Keycloak on localhost..."
  start_keycloak "$LOCAL_IDP"
  update_client_uris down

  log "Restoring API..."
  stop_port 8080
  start_api "$LOCAL_ISSUER" "$LOCAL_WEB" "$LOCAL_S3"
  update_image_urls "$LOCAL_S3"
  move_owner_accounts "$LOCAL_ISSUER" \
    '^https?://[a-z0-9-]+\.(trycloudflare\.com|ngrok-free\.app|ngrok\.app|ngrok\.io|duckdns\.org)/realms/kamerbiz$'

  log "Restoring web dev server..."
  stop_web
  start_web_dev "$LOCAL_IDP"

  log ""
  log "Localhost mode restored."
}

case "${1:-}" in
  up) cmd_up ;;
  down) cmd_down ;;
  *)
    echo "Usage: $0 {up|down}" >&2
    exit 2
    ;;
esac

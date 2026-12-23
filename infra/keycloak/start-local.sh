#!/bin/sh
# Realm interpolation happens inside Keycloak; credentials never enter the browser.
set -eu
if [ -n "${GOOGLE_CLIENT_SECRET_FILE:-}" ]; then
  GOOGLE_CLIENT_SECRET=$(cat "$GOOGLE_CLIENT_SECRET_FILE")
  export GOOGLE_CLIENT_SECRET
fi
GOOGLE_ENABLED=false
if [ -n "${GOOGLE_CLIENT_ID:-}" ] && [ -n "${GOOGLE_CLIENT_SECRET:-}" ]; then
  GOOGLE_ENABLED=true
fi
export GOOGLE_ENABLED
exec /opt/keycloak/bin/kc.sh "$@"

#!/usr/bin/env bash
# dev/ops rehearsal only. Creates a NEW DB and never overwrites an existing DB.
set -euo pipefail
dump=${1:?dump required}
destination=${2:?new database name required}
[[ "$destination" =~ ^[a-z][a-z0-9_]{0,62}$ ]] || { echo 'Use a simple new database name.' >&2; exit 1; }
pg_restore --list "$dump" >/dev/null
createdb "$destination"
pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname="$destination" "$dump"

#!/usr/bin/env bash
# Uses libpq PGHOST, PGPORT, PGUSER and PGPASSFILE. Supply the database and a new dump path.
set -euo pipefail
umask 077
database=${1:?database required}
destination=${2:?destination required}
temporary=$(mktemp "${destination}.partial.XXXXXX")
trap 'rm -f "$temporary"' EXIT
pg_dump --format=custom --no-owner --no-acl --dbname="$database" --file="$temporary"
pg_restore --list "$temporary" >/dev/null
# Publish atomically without replacing an earlier backup.
ln "$temporary" "$destination"

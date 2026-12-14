#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
if (( $# > 1 )); then
  echo "Usage: bash infra/demo/seed.sh [local-account-email]" >&2
  exit 2
fi

demo_owner_query="username=test-user"
demo_owner_email="test-user@kamerbiz.local"
demo_name="Maison Ndé Demo"
demo_slug="maison-nde-demo"
demo_prefix="a2000000-0000-4000-8000-0000000000"
demo_promotions=false
if (( $# == 1 )); then
  [[ "$1" == *@* ]] || { echo "Supply the email of an existing local account." >&2; exit 2; }
  demo_owner_query="email=$1"
  demo_owner_email="$1"
  demo_name="KamerBiz QA Boutique"
  demo_slug="kamerbiz-qa-boutique"
  demo_prefix="a3000000-0000-4000-8000-0000000000"
  demo_promotions=true
fi
demo_business="${demo_prefix}01"
demo_bucket="${S3_BUCKET:-kamerbiz-products}"
demo_public_base="${S3_PUBLIC_BASE_URL:-http://localhost:9000/$demo_bucket}"
demo_issuer="${KEYCLOAK_ISSUER_URI:-http://localhost:8081/realms/kamerbiz}"

demo_subject="$(
  docker compose exec -T keycloak sh -ec '
    conf="$(mktemp -d)"
    trap '\''rm -f "$conf/kcadm.config"; rmdir "$conf"'\'' EXIT
    /opt/keycloak/bin/kcadm.sh config credentials --config "$conf/kcadm.config" \
      --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" \
      --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
    /opt/keycloak/bin/kcadm.sh get users --config "$conf/kcadm.config" -r kamerbiz \
      -q "$1" -q exact=true --fields id --format csv --noquotes
  ' _ "$demo_owner_query" | tr -d '\r' | sed '/^id$/d'
)"
if [[ ! "$demo_subject" =~ ^[0-9a-fA-F-]{36}$ ]]; then
  printf '%s\n' "Expected exactly one matching account in the local Keycloak realm." >&2
  exit 1
fi

# These UUIDs must match the image keys in seed.sql.
demo_images=(ankara-dress batik-shirt woven-tote wax-pouch)
for index in "${!demo_images[@]}"; do
  demo_image="${demo_images[$index]}"
  demo_key="$demo_bucket/businesses/$demo_business/products/${demo_prefix}1$((index + 1)).webp"
  docker compose exec -T minio sh -ec '
    conf="$(mktemp -d)"
    trap '\''rm -f "$conf/config.json"; rmdir "$conf" 2>/dev/null || true'\'' EXIT
    mc --config-dir "$conf" alias set demo http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
    mc --config-dir "$conf" pipe --attr "Content-Type=image/webp" "demo/$1" >/dev/null
  ' _ "$demo_key" < "infra/demo/images/$demo_image.webp"
done

docker compose exec -T postgres psql -X -U kamerbiz -d kamerbiz -v ON_ERROR_STOP=1 \
  -v "demo_subject=$demo_subject" -v "demo_issuer=$demo_issuer" \
  -v "demo_public_base=${demo_public_base%/}" -v "demo_business=$demo_business" \
  -v "demo_prefix=$demo_prefix" -v "demo_name=$demo_name" -v "demo_slug=$demo_slug" \
  -v "demo_owner_email=$demo_owner_email" -v "demo_promotions=$demo_promotions" < infra/demo/seed.sql

printf '%s\n' "Demo storefront: http://localhost:5173/store/$demo_slug" \
  "Vendor login: $demo_owner_email. Use a fake Mobile Money reference, such as DEMO-12345."

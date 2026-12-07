#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
demo_business="a2000000-0000-4000-8000-000000000001"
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
      -q username=test-user -q exact=true --fields id --format csv --noquotes
  ' | tr -d '\r' | sed '/^id$/d'
)"
if [[ ! "$demo_subject" =~ ^[0-9a-fA-F-]{36}$ ]]; then
  printf '%s\n' "The local Keycloak realm must contain exactly one test-user." >&2
  exit 1
fi

# These UUIDs must match the image keys in seed.sql.
demo_images=(ankara-dress batik-shirt woven-tote wax-pouch)
for index in "${!demo_images[@]}"; do
  demo_image="${demo_images[$index]}"
  demo_key="$demo_bucket/businesses/$demo_business/products/a2000000-0000-4000-8000-00000000001$((index + 1)).webp"
  docker compose exec -T minio sh -ec '
    conf="$(mktemp -d)"
    trap '\''rm -f "$conf/config.json"; rmdir "$conf" 2>/dev/null || true'\'' EXIT
    mc --config-dir "$conf" alias set demo http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
    mc --config-dir "$conf" pipe --attr "Content-Type=image/webp" "demo/$1" >/dev/null
  ' _ "$demo_key" < "infra/demo/images/$demo_image.webp"
done

docker compose exec -T postgres psql -X -U kamerbiz -d kamerbiz -v ON_ERROR_STOP=1 \
  -v "demo_subject=$demo_subject" -v "demo_issuer=$demo_issuer" \
  -v "demo_public_base=${demo_public_base%/}" < infra/demo/seed.sql

printf '%s\n' "Demo storefront: http://localhost:5173/store/maison-nde-demo" \
  "Vendor login: local Keycloak test-user. Use a fake Mobile Money reference, such as DEMO-12345."

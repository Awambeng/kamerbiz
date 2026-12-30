# Pilot operations

## Run the candidate locally

Use Java 21, Maven, Node 22 or later, Docker and Compose with support for the `!override` tag. Install the locked web dependencies in `apps/web` with `npm ci`. For interactive development follow the root README. For a disposable browser environment, run the following from the root.

```bash
(cd apps/web && npx playwright install chromium)
bash infra/test/run-browser.sh
```

To include the synthetic commerce workload and a database recovery rehearsal after the browser journeys, run:

```bash
RUN_COMMERCE_WORKLOAD=true bash infra/test/run-browser.sh
```

CI uses this mode. The recovery rehearsal executes the production backup and restore scripts inside the isolated PostgreSQL container. It restores into a new synthetic database and compares order, refund, commission, payout, allocation and migration totals. It does not restore S3 objects, Keycloak's database or external payment records. Those require an operator rehearsal in the intended hosting environment.

The dedicated Compose project is `kamerbiz-pilot-test`. It uses its own PostgreSQL, Keycloak and object-store volumes. The runner starts the API on 18080, the web app on 15173, Keycloak on 18081, PostgreSQL on 25434 and S3 on 29000. Playwright creates synthetic users, products, payments and commission records. Stop the test dependencies with `infra/test/stack.sh stop`. The stack preserves its fixtures between runs. The admin bootstrap script applies only to the local synthetic identity. Browser logs are under `target/pilot-test/`.

For the full regression, point `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` at a dedicated disposable PostgreSQL instance and run `mvn -B verify` from the root. The default storage integration test starts separate PostgreSQL and S3 Testcontainers. Where the Docker host cannot reach published container ports, set `TEST_S3_ENDPOINT` to an isolated real S3 endpoint and supply the application's S3 credentials. The same test then uploads, reads and deletes objects using the supplied storage. Run `npm run build`, `npm run format:check` and `npm run markdown:check` in `apps/web`. JaCoCo's report is in `services/api/target/site/jacoco/index.html`.

## Prepare the deployment

The candidate uses one TLS reverse proxy serving the web assets, one API and one Keycloak process. The production Compose file connects them to separately provisioned PostgreSQL and S3 services. Allocate separate databases and credentials for the API and Keycloak. Give the API identity access only to its application database and two buckets. Restrict public reads to product images. Keep the evidence bucket private and block public policies and ACLs on it. Test an authenticated evidence read and a denied anonymous read in the actual storage account. Configure backup retention and replication before real orders.

Build from an approved commit and push the two images to your own registry as part of a separately authorized release.

```bash
docker build -f services/api/Dockerfile -t kamerbiz-api:candidate .
docker build -f apps/web/Dockerfile -t kamerbiz-web:candidate .
```

Configure a hostname and a renewable TLS certificate. The web image reads `fullchain.pem` and `privkey.pem` from a read-only mount under `/run/tls`. Grant the proxy UID 101 read access to its key. The API and identity service have internal ports only. The reverse proxy exposes the realm at `/identity`, applies guest request limits and suppresses request-path logging. Use separate storage and static origins only over HTTPS. TLS renewal and DNS belong to the host operator.

Prepare three private configuration files outside Git, readable only by the operator and deployment service.

| File                 | Required settings                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compose environment  | `WEB_IMAGE` and `API_IMAGE` as registry image digests, `TLS_DIR`, `WEB_ORIGIN` as the external HTTPS origin without a trailing slash, absolute `API_ENV_FILE` and `IDENTITY_ENV_FILE`                                                                                                                                                                                           |
| API environment      | `WEB_ORIGIN`, `DB_URL` (JDBC PostgreSQL URL with certificate verification), `DB_USERNAME`, `DB_PASSWORD`, `KEYCLOAK_ISSUER_URI` (external origin + `/identity/realms/kamerbiz`), `KEYCLOAK_JWK_SET_URI` (issuer + `/protocol/openid-connect/certs`), `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_PUBLIC_BASE_URL`, `PAYMENT_EVIDENCE_BUCKET` |
| Identity environment | `KC_DB_URL`, `KC_DB_USERNAME`, `KC_DB_PASSWORD`, initial `KC_BOOTSTRAP_ADMIN_USERNAME` and `KC_BOOTSTRAP_ADMIN_PASSWORD`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`                                                                                                                                                                                   |
| Optional API email   | `APP_NOTIFICATIONS_EMAIL_ENABLED=true`, `APP_NOTIFICATIONS_SENDER`, `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`. STARTTLS is required in the production profile.                                                                                                                                                                     |

The import in `infra/production/realm.json` enables verification, reset, PKCE and bounded sessions. It includes no fixture users. Placeholder expansion occurs at Keycloak import. Existing realms require an explicit reviewed configuration update. Configure a permanent, MFA-protected Keycloak administrator before retiring the bootstrap credentials. Check both a registration verification email and a password-reset email at the intended delivery provider.

Both Compose stacks mount the KamerBiz theme. For an existing realm, restart Keycloak with the theme mount, then open **Realm settings → Themes** and select `kamerbiz` for **Login theme** and **Email theme**. In **Localization**, enable internationalization, add `en` and `fr`, and set the default to `en`. Under **Clients → kamerbiz-web → Settings**, set **Home URL** to the web origin followed by `/`. Open the app in a private browser window and verify login, registration and password recovery in both languages.

Validate without exposing resolved secrets. On a separately approved deployment host the commands are:

```bash
docker compose --env-file /run/kamerbiz/deploy.env -f infra/production/compose.yml config --quiet
docker compose --env-file /run/kamerbiz/deploy.env -f infra/production/compose.yml up -d
```

After release, check the internal API liveness and readiness endpoints at `/actuator/health/liveness` and `/actuator/health/readiness`. Readiness includes a real database check. Check the public discovery document, storefront, login and one synthetic evidence upload. Collect structured API logs without recording authorization headers, request paths containing tracking tokens or evidence bodies. Monitor process health, DB connections and storage capacity, backup age, failed logins, receipt-review backlog and retry exhaustion. Failure counters in the email queue are visible in `account_notification.email_attempts`. Mail retries use exponential backoff for up to eight attempts within seven days. An SMTP acceptance followed by a process crash may deliver a duplicate email. In-app notifications stay in the account inbox across retries.

## Administrator guide

An authenticated user acquires platform administration only through a local `PLATFORM_ADMIN` role in PostgreSQL. The initial operator must verify the intended account's exact issuer and subject before granting it. Use the database's restricted operations role and retain the change ticket. For example, in an authorized operator `psql` session, set variables `issuer`, `subject` and `ticket` to reviewed values. Require exactly one insertion for a new bootstrap grant.

```sql
WITH granted AS (
  INSERT INTO user_platform_role(id,user_id,role)
  SELECT gen_random_uuid(),id,'PLATFORM_ADMIN' FROM user_account
  WHERE identity_issuer=:'issuer' AND identity_subject=:'subject' AND status='ACTIVE'
  ON CONFLICT DO NOTHING RETURNING user_id
)
INSERT INTO platform_audit(actor_id,action,target_id,new_value,reason)
SELECT user_id,'OPERATOR_BOOTSTRAP',user_id,'PLATFORM_ADMIN',:'ticket' FROM granted;
```

The audit row identifies the recipient. The database operator's identity belongs in the change ticket and database audit log. Sign in, open Administration, select a collection and review the target before entering a reason. A product moderation action removes that listing from the public catalogue and prevents new checkouts. Account suspension takes effect on the next restricted request even with an existing access token. Moderating an account and taking its business's products off sale are separate actions. Orders and commissions keep their history. Admins can review disputed commission records but cannot resolve them. Vendor and agent agree to close disputes through their own commission screens. Do not enter customer contact details or financial credentials in reasons.

A deletion request locks the local account and records an audit entry. The operator must verify the request, stop active listings where necessary, review unsettled orders and commissions, and apply the approved retention policy to identity, evidence, application data and backups. The current implementation requires operator follow-through for erasure. Establish the retention period, escalation contact and response deadline before admitting real people.

## Backup and recovery

Use an encrypted backup destination with restricted read access. Use a protected libpq service configuration or `PGPASSFILE`. Export `PGHOST`, `PGPORT` and `PGUSER` as appropriate. Each command below uses a new destination. Never restore a test archive over the operating database.

```bash
infra/production/backup.sh kamerbiz /secure-backup/kamerbiz-20261208.dump
infra/production/restore.sh /secure-backup/kamerbiz-20261208.dump kamerbiz_rehearsal
```

Repeat for Keycloak's own database. Back up product and evidence buckets using the storage provider's encrypted versioning, replication and recovery tooling. Keep identity exports, secret recovery material and TLS renewal information in restricted storage. Rehearse restoration to an isolated network, validate Flyway checksums, compare order counts and payout totals, verify a restored object and an authorized login. Record recovery time and recovery point from the rehearsal.

Before upgrading, take backups and record the current image digests, schema version and last reconciled order. Stop new writes if the upgrade requires downtime. Roll back application images only when the earlier version is compatible with the migrated schema. For incompatible schemas restore into a new database, reconcile intervening writes and switch connections only after explicit operator approval. Reconcile external payments and payouts from their references, retaining the original evidence.

## Troubleshooting

| Symptom                                         | Check                                                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| API is live but not ready                       | PostgreSQL reachability, DB grants, Flyway checksums and constraints. Inspect data mismatches before retrying a migration.     |
| Login works but API rejects the token           | Exact issuer, audience, JWK endpoint, expiration, active local account and system clocks.                                      |
| Private receipt fails to load                   | Store membership and role, separate evidence bucket, object existence, S3 endpoint and credentials.                            |
| Notification email stops arriving               | Verified recipient, active account, SMTP/TLS configuration, pending and exhausted retries.                                     |
| Commission stays pending                        | Payment must be verified and fulfilment completed. Examine the commission event history and any refund.                        |
| Local container is healthy but clients time out | Test connection from the process running the API. Use the documented external-test endpoints or a reachable isolated database. |

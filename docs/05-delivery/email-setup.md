# Email setup and testing

KamerBiz has two SMTP senders. Keycloak sends verification and password-recovery emails. The API sends generic account notifications and team invitations. Configure both separately. Commission reminders and weekly summaries stay in-app even when email is enabled.

## Local inbox

Use fictional accounts. Mailpit captures messages locally without an external relay. Its UI contains active verification/reset/invitation links: keep it on localhost and do not expose it to the internet. Captures are temporary and limited to 500 messages.

From the repository root:

```sh
docker compose up -d --wait mailpit
```

Mailpit starts with the default local Compose stack.

Open [the development inbox](http://localhost:8025). SMTP listens on localhost port 1025. The isolated browser stack uses a different inbox at [localhost:18025](http://localhost:18025) and SMTP port 11025. Its data and Keycloak configuration are separate from your development account.

| Sender                              | SMTP host   | SMTP port |
| ----------------------------------- | ----------- | --------- |
| Development API running on the host | `localhost` | 1025      |
| Development Keycloak container      | `mailpit`   | 1025      |
| Isolated regression API on the host | `localhost` | 11025     |
| Isolated Keycloak container         | `mailpit`   | 1025      |

### API sender

Export these settings in the terminal/IDE that starts the API, then restart that API process:

```sh
export APP_NOTIFICATIONS_EMAIL_ENABLED=true
export APP_NOTIFICATIONS_SENDER=notifications@kamerbiz.test
export SMTP_HOST=localhost SMTP_PORT=1025
export SMTP_AUTH=false SMTP_STARTTLS=false
```

A repository `.env` supplies Docker Compose interpolation; it does not automatically export values into an already-running Java process. Keep real secrets in the private API environment/secret store, never in VITE variables or committed files.

Application alerts require an active account, a verified email and a notification less than seven days old. Sending permits up to eight total attempts, with exponential waits starting at 60 seconds. Automatic sending stops after the eighth failed attempt. SMTP acceptance is recorded separately from in-app read state. A generic alert includes the workspace origin and no order amount, transaction reference, ID evidence or customer details. SMTP timeouts bound each attempt. An email outage does not remove commerce readiness.

### Keycloak sender

Use the existing Keycloak administrator environment or a private password file. Do not put real credentials in shell history. For an unchanged local bootstrap, the admin name is `local-admin`; use your configured password, not a guessed production value.

```sh
export KEYCLOAK_ADMIN_URL=http://localhost:8081
export KEYCLOAK_REALM=kamerbiz
export KEYCLOAK_ADMIN=local-admin
export KEYCLOAK_ADMIN_PASSWORD_FILE=/absolute/path/to/private-keycloak-password
KEYCLOAK_EMAIL_LOCAL_CAPTURE=true SMTP_HOST=mailpit SMTP_PORT=1025 \
  SMTP_FROM=accounts@kamerbiz.test SMTP_AUTH=false SMTP_STARTTLS=false \
  python3 infra/keycloak/configure-email.py
```

Inside Docker, Keycloak reaches the `mailpit` service on its private network; the host API uses `localhost`. The helper changes only SMTP and an explicitly requested verification policy. It preserves Google providers, branding, clients and authentication flows. It refuses to replace a different existing SMTP host unless the operator reviews it and explicitly sets `KEYCLOAK_EMAIL_REPLACE=true`. Existing realm volumes are updated through the Admin API; editing the import JSON alone does not reconfigure them.

To require verification, rerun the command with `KEYCLOAK_VERIFY_EMAIL=true` after confirming capture works. This can require existing unverified accounts to verify their address at their next sign-in. By default the helper leaves the current policy unchanged. Do not enable it against an unreachable sender.

With the current Keycloak version and required verification, registration collects email/name first, sends a verification link and then asks the user to create a password. This is the recommended upstream flow; the deprecated option that puts passwords before verification is not enabled. Users can recover an unfinished registration through Forgot password. The English/French subject and form branding follow the realm theme. Email language follows the account’s stored Keycloak locale; changing only the unauthenticated login screen language may not change an existing account’s email language. See [Keycloak's registration guidance](https://www.keycloak.org/docs/26.8.0/server_admin/#_user-registration).

## Delivery monitoring

Platform administrators open **Administration → Email delivery**. The collapsed header highlights failures; the panel offers counts, a status filter, paging and refresh. Recipients are masked. Only fixed categories are shown: authentication, configuration or transport failure. SMTP credentials, provider replies and action links are never returned by this endpoint. Owner, manager, staff and agent accounts cannot access it.

- **Queued:** waiting for its first attempt, or an invitation pending its immediate attempt.
- **Retrying:** a notification failed; its next attempt is scheduled.
- **Failed:** notification retries are exhausted, or an invitation's one-time send failed.
- **Accepted by SMTP:** the server accepted the message. This does not prove inbox delivery, reading or absence of spam filtering.
- **Not eligible:** the alert is too old or its recipient is unverified/inactive, or an unsent invitation expired/closed.

Correct SMTP settings before using **Retry email**. The confirmation explains that a message may arrive twice if the SMTP server accepted it before the connection failed. Only recent failed eligible notification alerts can be requeued. Duplicate/stale requests fail safely; each accepted reset is audited. Sending follows the existing background worker and its retry limit.

Team invitations contain a bearer link. The raw token is not retained for automatic retries. Owners see a failed-email note in Team and can share the freshly generated link or choose **Renew invitation**. Renewal invalidates the previous invitation. Revoked/expired invitations are not sent. Keycloak's own verification/reset delivery is managed in its admin console, not the API queue.

## Production setup

Local capture is a development tool. Before real accounts:

1. Choose the production SMTP service, verified sender/domain and operator responsible for delivery. Complete its DNS sender verification and SPF/DKIM/DMARC configuration using that provider's instructions; these are not established by local tests.
2. Configure API `SMTP_HOST`, `SMTP_PORT` (normally the provider's STARTTLS submission port), `SMTP_USERNAME`, `SMTP_PASSWORD`, `APP_NOTIFICATIONS_SENDER` and `APP_NOTIFICATIONS_EMAIL_ENABLED=true` through the private API environment. The production profile requires SMTP authentication and STARTTLS and rejects missing/default sender credentials. Its connection/read/write timeouts are five seconds.
3. Configure the same provider separately in Keycloak. The helper accepts `SMTP_PASSWORD_FILE`, requires authenticated STARTTLS outside explicit local capture and accepts remote Admin API URLs only over HTTPS. Use the real `SMTP_FROM`; do not pass development `mailpit` settings to production. Confirm both English/French verification and reset delivery to an address you control before requiring verification for users.
4. Confirm `WEB_ORIGIN` is the reviewed public HTTPS origin. Rehearse links, expired/reused actions, delivery failure/recovery, operator permissions and mailbox/spam behavior. A positive SMTP result is not a recipient-delivery guarantee.
5. Monitor application failed/retrying counts and Keycloak/provider events. SMTP can accept a message and lose the acknowledgement, so retries are at-least-once rather than an exactly-once delivery promise. Do not log message bodies, credentials or verification/reset links. Retain the established privacy, review and backup approval gates.

The production deployment and real-provider delivery remain operator acceptance work. No production credentials or real recipient messages are needed for the isolated regression below.

## Automated regression

```sh
E2E_CHROME_PATH=/usr/bin/google-chrome RUN_COMMERCE_WORKLOAD=true \
  bash infra/test/run-browser.sh
```

The runner starts the isolated inbox, enables capture for its synthetic realm/API and shortens notification retry delays for testing. Existing journeys use their normal verification policy. The email-specific journey temporarily requires verification and shortens action-token life to test expiry, then restores the known test baseline. Mailpit's local Chaos API simulates SMTP rejection and is reset during cleanup. It is enabled only in the isolated inbox; [Mailpit documents this test feature](https://mailpit.axllent.org/docs/integration/chaos/). No relay to an outside address is configured.

Database tests cover the retry cap/backoff, safe categories, authorization, masking, pagination, concurrent requeue, stale requests, ineligible recipients and revoked/expired invitations. Recovery includes email attempt/acceptance counts and retry audit rows. See the [manual email cases](manual-pilot-testing.md#email-verification-and-password-recovery).

## Customer stock alerts

The same `APP_NOTIFICATIONS_EMAIL_ENABLED` flag and application SMTP sender enable one-time guest stock alerts. Sold-out product pages expose the form only when enabled. Requests require explicit consent and email confirmation; they do not enroll recipients in marketing. See the [alert policy](back-in-stock-plan.md) and [manual acceptance cases](manual-pilot-testing.md#one-time-back-in-stock-alerts). Keycloak account-verification email remains a separate sender configuration.

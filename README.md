# KamerBiz

**Stronger businesses. A stronger Cameroon.**

KamerBiz is building simple, accessible tools to help Cameroonian small businesses sell, manage and grow. The first release focuses on businesses selling physical products. English is the default product language, with French support.

## Project status

**Stage:** Controlled pilot candidate under verification. The readiness checklist records working journeys, open release gates and operator requirements.

## Start here

1. [Project overview](docs/01-project/project-overview.md)
2. [MVP scope](docs/02-product/mvp-scope.md)
3. [Key workflows](docs/02-product/key-workflows.md)
4. [Technical overview](docs/04-technical/technical-overview.md)
5. [Development workflow](docs/05-delivery/development-workflow.md)
6. [Security baseline](docs/04-technical/security-baseline.md)
7. [Design system](docs/03-brand/design-system.md)
8. [Contributing and onboarding](CONTRIBUTING.md)
9. [Architecture Decision Records](docs/06-decisions/README.md)

## Repository structure

- `apps/web`: React + TypeScript web experience. UI follows the [design system](docs/03-brand/design-system.md).
- `services/api`: Java 21 + Spring Boot modular monolith API.
- `docs`: product, technical, delivery and architecture documentation.
- `.github`: issue and PR templates, ownership, dependency updates and CI.

## Local development

Prerequisites: Git, Node.js 22+, npm, Java 21, Maven 3.9+, and Docker Compose.

Set JAVA_HOME to the JDK installation root and confirm that `mvn -v` reports Java 21 before starting the API. On Ubuntu with the standard Java 21 package, use `export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64`. After correcting a shell startup file, open a new terminal or export the corrected value in the current terminal.

1. Copy local configuration: `cp .env.example .env`.
2. Start PostgreSQL, Keycloak, and local object storage: `docker compose up -d postgres keycloak minio minio-init`.
3. Start the API: `cd services/api && mvn spring-boot:run`.
4. In another terminal, install and start the web app: `cd apps/web && npm ci && npm run dev`.
5. Open the Vite URL printed in the terminal. API health: `http://localhost:8080/api/v1/health`.

Product images use the local MinIO S3 compatible service. The bucket is created automatically and product images are publicly readable for storefront display. Production must use a managed S3 compatible bucket and configure its public read policy or CDN URL through the S3 environment variables.

The local Keycloak realm enables self registration and password recovery for development. Email verification is disabled locally. Use the optional [local email inbox and setup guide](docs/05-delivery/email-setup.md) to test verification, recovery, invitations and notifications. Configure production SMTP and verify recipient-side delivery before public launch. Never reuse local credentials outside a local machine.

The local Keycloak container uses development mode and an embedded database. Production requires a hardened Keycloak deployment with PostgreSQL persistence, TLS, SMTP, managed secrets, backups, monitoring, and recovery testing.

### Try the demo storefront

For manual acceptance testing with your own local account, run `bash infra/demo/seed.sh your-local-email@example.test` and follow the [manual pilot test guide](docs/05-delivery/manual-pilot-testing.md).

With the local stack running and the API migrations applied, run `bash infra/demo/seed.sh` from the repository root. It adds Maison Ndé Demo to the local database, uploads four product photos to MinIO, and assigns ownership to the existing local Keycloak `test-user`. Running the seed again preserves orders and stock levels.

Open [Maison Ndé Demo](http://localhost:5173/store/maison-nde-demo). Attach one of the images from `infra/demo/images` to test receipt upload. The checkout asks for a screenshot only, with no transaction reference to type. The sample payment numbers are dummy values. Sign in on the workspace home page with the development account in [the local realm](infra/keycloak/kamerbiz-realm.json) and open **Payments** to review the submission. A verified payment moves the reserved order into **Preparing** automatically.

The Ankara Midi Dress starts with one unit. Open it in two separate browsers, start checkout in both, and continue to payment. One shopper gets the reservation. The other sees the catalogue refresh before any payment details are shown. Reload the winning shopper's tab and use the link to resume or track the order. Cancel the unpaid checkout to make the dress available again. Unpaid reservations expire after 15 minutes. After a real transfer, the tracking link and order reference let the shopper contact the store if payment was sent after the reservation closed.

## Engineering workflow

Every change starts with a GitHub Issue. Work moves through **Backlog → Ready → In Progress → Review → Done**. Implement on an issue branch and merge through a reviewed PR. An issue is Done only after merge and acceptance criteria are met. See [development workflow](docs/05-delivery/development-workflow.md).

## Security

Read [SECURITY.md](SECURITY.md) and the [security baseline](docs/04-technical/security-baseline.md). Report vulnerabilities privately. Repository administrators must enable secret scanning, push protection, Dependabot security updates, and branch protection with required checks in GitHub settings.

## Product principles

- Mobile first and simple to use.
- English by default, French supported.
- Tenant data isolation is mandatory.
- Customer payments go directly to vendors in the MVP; KamerBiz does not hold funds.
- A payment screenshot is evidence to review, not proof of payment.

## Controlled pilot candidate

This branch adds agent enrollment, personal agent storefronts, product promotion, referral attribution, commission and payout tracking, moderation, notifications and pilot operations. Enrolled agents create their public collection from **My storefront** and prepare captions/PNG referral cards from **Products to promote → Sharing kit**. Owners review completed weeks from **Overview → Your week in review**. Grouped commission reminders and weekly notices have account preferences under **Notifications → Reminders and summaries**. Consult the readiness report before using real accounts or financial records.

- [Implementation checklist, test evidence and launch gates](docs/05-delivery/pilot-readiness.md)
- [14 December regression results, blockers and remaining requirements](docs/05-delivery/regression-2026-12-14.md)
- [Vendor orders, payments and refunds](docs/04-technical/vendor-commerce.md)
- [Google sign-in and private owner/shop verification setup](docs/05-delivery/google-and-verification-setup.md)
- [Agent and vendor network workflows](docs/04-technical/agent-network-api.md)
- [Commission and attribution rules](docs/06-decisions/ADR-0005-agent-attribution-and-settlement.md)
- [Local testing, deployment, administration, backup and rollback](docs/05-delivery/pilot-operations.md)
- [Measured synthetic commerce workload](docs/05-delivery/commerce-workload.md)

# KamerBiz regression checkpoint — 14 December 2026

The candidate is **incomplete and not approved for a controlled production pilot**. The complete backend regression was executed and failed because its database and container dependencies could not start. No browser journey passed in this execution. Successful compilation and component tests do not satisfy the original acceptance criteria.

## Scope and implementation

Continued `feat/26-pilot-readiness` from `81391d3`, with a clean initial working tree. Existing commits already implement independent agent enrollment, product promotions, server-side attribution, commission snapshots, payout recording, refunds, moderation, notifications, bilingual workspaces and operations tooling. These implementations were retained. Work is tracked by [issue #26](https://github.com/Awambeng/kamerbiz/issues/26) and [draft PR #27](https://github.com/Awambeng/kamerbiz/pull/27).

This execution adds vendor dispute controls in English and French. Owners and managers can report discrepancies on pending, payable, paid or reversed commissions. Disputed records offer no new settlement action. The controls call the existing business-scoped endpoint and preserve payout history. Six component tests cover translated labels, role visibility, preventing another payout for a paid entry, scoped dispute submissions and retaining payout allocations, retry key and transfer details. The browser sale/refund journey now includes vendor dispute reporting and the agent's resulting disputed status; that extension remains unverified against real services.

The API's Spring Boot 4.2 test slices lacked the Boot security test module and failed to create `HttpSecurity`. Replacing the direct `spring-security-test` dependency with the managed `spring-boot-starter-security-test` restores the actual security filter chain in the existing eight security and payment controller tests. All eight now pass without changing their assertions.

The browser runner now registers process cleanup immediately after starting the API, so a subsequent web build failure cannot leave that API running. Existing formatting failures in six frontend/document files were corrected. No financial calculation rules, applied migrations, database schema, public API paths, custody model or architectural decisions were changed. ADR 0005 still governs attribution and external settlement.

## Environment and commands

Tests used synthetic fixtures only. The available runtime is Node 26.15.0 through NVM and IntelliJ's Java 25.0.5.1/Maven distribution. Java compilation targets release 21. Target-runtime execution on Java 21 and Node 22 remains required. Network-enabled executions were necessary to resolve Maven and npm dependencies. Dependency caches were stored under `/tmp`.

For this host, command shells used these executable paths:

```bash
export JAVA_HOME=/snap/intellij-idea/172/jbr
export PATH="$JAVA_HOME/bin:/snap/intellij-idea/172/plugins/maven-plugin/lib/maven3/bin:/home/bolan-dev/.nvm/versions/node/v26.15.0/bin:$PATH"
```

| Actual command                                                                                                                                                                                            | Result                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --cache /tmp/kamerbiz-npm-cache` in `apps/web`                                                                                                                                                    | Passed; locked dependencies installed.                                                                                                                           |
| `npm run build` in `apps/web`                                                                                                                                                                             | Passed; TypeScript and Vite production bundle completed.                                                                                                         |
| `node --test --test-reporter=tap src/catalog/*.test.mjs src/storefront/*.test.mjs src/dashboard/*.test.mjs src/network/*.test.mjs` in `apps/web`                                                          | Passed outside the sandbox: **38 tests, 38 pass, 0 fail, 0 skipped**.                                                                                            |
| `mvn -B --no-transfer-progress -Dmaven.repo.local=/tmp/kamerbiz-m2 verify`                                                                                                                                | Initial run: 101 tests, 39 errors. Eight were reproducible missing-security-test-context defects; repaired.                                                      |
| `mvn -B --no-transfer-progress -Dmaven.repo.local=/tmp/kamerbiz-m2 -Dtest=SecurityConfigurationTest,BusinessSecurityConfigurationTest,PaymentControllerTest -Dsurefire.failIfNoSpecifiedTests=false test` | Passed: eight tests, zero failures/errors/skips, including the root formatting check.                                                                            |
| `mvn -o -B --no-transfer-progress -Dmaven.repo.local=/tmp/kamerbiz-m2 verify`                                                                                                                             | Final complete backend attempt: **101 tests, 70 pass, 31 errors, 0 assertion failures, 0 skipped**. API main/test compilation passed; packaging was not reached. |
| `mvn -N -o -B --no-transfer-progress -Dmaven.repo.local=/tmp/kamerbiz-m2 com.diffplug.spotless:spotless-maven-plugin:3.11.0:check`                                                                        | Passed: 92 Java files and two POMs clean.                                                                                                                        |
| `mvn -o -B --no-transfer-progress -f services/api/pom.xml -Dmaven.repo.local=/tmp/kamerbiz-m2 org.jacoco:jacoco-maven-plugin:0.8.14:report`                                                               | Report generated from the partially executed suite; limitations below.                                                                                           |
| `npm audit --json --cache /tmp/kamerbiz-npm-cache`                                                                                                                                                        | Exit 1: four low findings in Markdown development dependencies; zero moderate/high/critical findings.                                                            |
| `npx --no-install playwright test --list`                                                                                                                                                                 | Discovers four browser journeys; discovery does not execute them.                                                                                                |
| `bash infra/test/run-browser.sh`                                                                                                                                                                          | Blocked before service startup: Docker socket permission denied.                                                                                                 |
| `bash -n infra/test/*.sh infra/production/*.sh`                                                                                                                                                           | Passed shell syntax validation.                                                                                                                                  |

The Node 26 runner inside this sandbox reported file-level successes without individual assertion results. The 38-test result above comes from the explicit network/elevated execution with all individual tests in the TAP output. Do not use the sandbox's file-only count as acceptance evidence.

Final `npm run format:check`, `npm run markdown:check` and `git diff --check` passed. Markdown validation covered 41 files with zero issues.

## Backend dependency errors

| Test class                         | Tests unable to execute successfully |
| ---------------------------------- | -----------------------------------: |
| CheckoutReservationIntegrationTest |                                    9 |
| AgentNetworkIntegrationTest        |                                    7 |
| ProductImageStorageIntegrationTest |                                    4 |
| ProductPersistenceIntegrationTest  |                                    3 |
| AdministrationIntegrationTest      |                                    3 |
| BusinessPersistenceIntegrationTest |                                    2 |
| NotificationMailerIntegrationTest  |                                    1 |
| SchemaUpgradeTest                  |                                    1 |
| HealthControllerTest               |                                    1 |
| Total                              |                                   31 |

The application-backed tests cannot connect to PostgreSQL at the default `localhost:5434`. Testcontainers cannot access a valid Docker environment. `docker ps` and the browser runner return `permission denied` on `/var/run/docker.sock`, including elevated execution; administrator access is also unavailable. No tests were disabled or weakened. Restore Docker access before diagnosing these suites' business behavior.

JaCoCo reports 1,089 of 2,310 Java lines covered (**47.14%**) and 325 of 830 branches (**39.16%**). This is partial, aggregate Java coverage accumulated during the attempted runs. It excludes database trigger logic and cannot establish the requested 85% critical-business-logic target. Financial state transitions, migrations, tenant isolation with real data, concurrent settlement and private storage remain unverified in this execution.

## Requirement status

“Implemented, unverified” means source/configuration exists but this execution has not established its acceptance criteria. “Incomplete” includes partially implemented requirements. Passing unit assertions are identified separately and do not upgrade a whole module to verified.

| Original requirement                | Current status          | Evidence or remaining work                                                                                                                                                                                                                                        |
| ----------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 Authentication and accounts     | Incomplete              | PKCE, local identity synchronization, backend status checks and administrative roles exist. Login, verification and recovery emails need real-service execution. Deletion currently locks the account and requires operator erasure and retention follow-through. |
| 5.2 Vendor workspace                | Implemented, unverified | Business/product/import/image/stock/order/payment/reporting and commission workspaces exist. Real-service regression and a complete control-by-control mobile review remain. Custom domains have no automated self-service setup.                                 |
| 5.3 Guest storefront                | Implemented, unverified | Store/cart/reservation/checkout/tracking and bilingual component assertions exist. Concurrent checkout, payment evidence and phone/desktop browser journeys remain blocked.                                                                                       |
| 5.4 Direct payments                 | Implemented, unverified | Manual confirmation, rejection/resubmission, private evidence, duplicate indicators and refund ledger exist. Two controller tests pass; real storage, authorization and lifecycle tests remain blocked.                                                           |
| 5.5 Agent marketplace               | Implemented, unverified | Independent enrollment, cross-vendor offers, links and sharing exist. Browser enrollment and discovery require the isolated stack.                                                                                                                                |
| 5.6 Vendor commission configuration | Implemented, unverified | Fixed/percentage terms, opt-in controls and immutable order terms exist. Database integration and boundary assertions must pass.                                                                                                                                  |
| 5.7 Referral engine                 | Implemented, unverified | Server-side product/browser attribution and 30-day rules exist. All seven agent integration tests are blocked; no cross-device guarantee.                                                                                                                         |
| 5.8 Commission engine               | Incomplete              | Core lifecycle/refunds/returns/snapshots exist but need real-PostgreSQL verification. Separate discount and tax features are absent; ADR 0005 documents the current merchandise basis. Current execution does not establish financial correctness.                |
| 5.9 Payouts                         | Implemented, unverified | Direct transfer records, allocations, retry guards and disputes exist. Six workspace regressions pass; concurrent settlement and complete journeys remain blocked.                                                                                                |
| 5.10 Administration                 | Incomplete              | User/product moderation, collections, audit and dispute resolution exist. General platform configuration management is absent. Real-service moderation and suspension checks remain blocked.                                                                      |
| 5.11 Notifications                  | Implemented, unverified | Transactional in-app events and optional email retries exist. Mailer integration is blocked; production SMTP delivery is unverified.                                                                                                                              |
| 5.12 Analytics                      | Incomplete              | Persisted vendor, agent and admin aggregates exist. Full real-data reconciliation and all requested administrator metrics in the UI remain outstanding.                                                                                                           |
| 6 UI, accessibility and languages   | Incomplete              | Production compilation and 38 assertions pass, including the new French dispute states. Full bilingual control audit, accessibility scans and responsive browser checks remain unverified.                                                                        |
| 7 Security                          | Incomplete              | Eight security/payment slice tests pass after repair. Comprehensive OWASP review, backend dependency scans, secret/image scans and real-service abuse tests remain required. npm findings are development-only low severity.                                      |
| 8 Database integrity                | Implemented, unverified | Forward migrations and constraints exist. Clean migration, populated upgrade and restore rehearsal cannot run without PostgreSQL/storage.                                                                                                                         |
| 9 Automated regression and coverage | Incomplete              | 38 frontend tests pass; 70 of 101 backend tests pass. Full backend/browser regression and 85% critical logic coverage are unmet.                                                                                                                                  |
| 10 Performance                      | Blocked                 | Existing 8 December workload results used older dependencies. No current latency or throughput measurement was made. Run the workload against current versions; longer representative-volume testing remains needed.                                              |
| 11 Operations                       | Implemented, unverified | Images, production profile, TLS proxy, backup/restore scripts and runbook exist. Image builds, actual restore, monitoring operation and production SMTP checks remain unverified.                                                                                 |
| 12 CI/CD                            | Incomplete              | CI defines frontend/backend/browser/security/image checks and CodeQL. Current commit needs successful CI. DAST and complete operational security evidence remain outstanding. No automatic production deployment was added.                                       |
| 13 Documentation                    | Incomplete              | Agent guide, operations guide, checklist and this report describe actual implementation and blockers. Final launch documentation must follow successful rehearsals and approved policy decisions.                                                                 |
| 14–17 Delivery and acceptance       | Incomplete              | Existing draft PR remains the review vehicle. No completion, merge, deployment or launch approval is claimed.                                                                                                                                                     |

## Remaining security and business decisions

The npm audit flags `katex`, `micromark-extension-math`, `markdownlint` and `markdownlint-cli2`, all low severity in development tooling. npm proposes a major rollback of the Markdown toolchain; no forced dependency rollback was applied. Backend and image vulnerabilities are **unknown**, not cleared by the frontend audit.

Before real accounts or orders, approve the retention and erasure schedule, who handles deletion requests and disputes, response deadlines, privacy notice for browser attribution, support contact, hosting and backup ownership. External refunds after payouts require actual vendor/agent reconciliation; the platform records history and moves no money. Self-referral checks cannot reliably identify a guest using another telephone number, as ADR 0005 already documents.

## Resume without repeating completed work

1. Read this report and inspect the branch diff. Keep the security starter dependency and vendor dispute implementation.
2. Obtain working Docker access for this process and use Java 21/Node 22. Install locked web dependencies if needed. Follow [pilot operations](pilot-operations.md); preserve development data and use only the dedicated test project.
3. Start `bash infra/test/stack.sh up -d --wait`. Use a new disposable PostgreSQL database for the complete Maven regression, setting `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` explicitly. Never point integration tests at an operating database.
4. Run `mvn -B verify`, the web production build, formatting and Markdown checks, then `bash infra/test/run-browser.sh`. Inspect every failing assertion; do not substitute the component suite for real-service workflows.
5. Inspect JaCoCo and add meaningful missing financial, authorization and transition tests. Verify SQL-trigger behavior through real database assertions. Complete uncovered negative and recovery scenarios from all 25 master E2E requirements.
6. Build and scan both images, execute clean/upgrade/restore rehearsals, verify private evidence access, real SMTP delivery and the production proxy. Re-run [commerce workload](commerce-workload.md) on current dependencies and record actual measurements.
7. Complete the explicitly incomplete features/policies above, update this report/checklist and the existing draft PR, and obtain review before pilot authorization.

Deployment steps, secret configuration, backup and rollback procedures remain in [pilot operations](pilot-operations.md). Production provisioning and deployment require separate authorization. This execution did not deploy, merge or replace any database.

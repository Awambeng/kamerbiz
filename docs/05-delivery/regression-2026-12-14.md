# KamerBiz regression and readiness — 14 December 2026

KamerBiz is **not finished or approved for production**. The implemented core commerce journeys now pass real-service regression in GitHub Actions. Retention/deletion policy, production email delivery, production recovery/proxy rehearsals and the additional scope gaps below remain open. No deployment or merge was performed.

Work continues on `feat/26-pilot-readiness`, tracked by [issue #26](https://github.com/Awambeng/kamerbiz/issues/26) and [draft PR #27](https://github.com/Awambeng/kamerbiz/pull/27). The initial checkout was clean at `81391d3`. Existing account, vendor, storefront, attribution, commission, payout, refund, moderation and notification implementations were preserved.

## Changes in this execution

- Connected owner/manager commission dispute controls to the existing tenant-scoped endpoint, in English and French. Paid and reversed records remain disputable; paid entries cannot offer another payout. Six component regressions exercise permissions, translations, requests and payout retry/allocation details.
- Exposed the persisted platform order value, agent-attributed order count and disputed commission count in the administrative dashboard. Browser assertions check the actual headings.
- Replaced floating-point subtraction in the refund form with integer minor-unit arithmetic and preserved the entered decimal amount in its request. Four boundary regressions cover fractional item totals, partial merchandise/delivery refunds and stock-only returns after a full monetary refund.
- Added a real-PostgreSQL storefront configuration test that flushes and clears persistence state before checking contact information, slug normalization, delivery fee and tenant-scoped business listings.
- Restored Spring Boot 4 security test support with the managed `spring-boot-starter-security-test`. Eight existing security/payment slice tests had failed to create `HttpSecurity`; their original assertions now pass.
- Fixed migration-test contamination: the populated upgrade test now restores the connection's original schema before returning it to the pool. Previously, two subsequent business tests queried a deleted temporary schema.
- Fixed browser startup: wait for persistent services, then execute the successful one-shot bucket initializer separately. Register cleanup immediately after API startup, retain failure logs and use the refund form's current accessible labels.
- Patched confirmed runtime vulnerabilities. Removed unused Nginx modules that pinned the vulnerable binary, required patched Nginx, refreshed the pinned Java 21 runtime and applied Ubuntu security updates. Both rebuilt application images pass high/critical scanning.
- Separated dependency-only Maven caches from fully verified build caches and made browser CI wait for the backend/frontend jobs. This addresses observed plugin download failures and Maven Central rate limiting.
- Added measured coverage reporting, optional synthetic workload execution and an isolated recovery rehearsal using the actual production backup/restore scripts.
- Corrected existing formatting failures and updated operating instructions, this report and the implementation checklist.

No applied Flyway migration, database schema, public API path, platform custody rule or financial eligibility policy changed in this execution. ADR 0005 remains authoritative. Refund requests preserve decimal text accepted by the existing BigDecimal contract. Significant new architecture was not introduced, so no new ADR was needed.

## Actual regression evidence

The local host has no usable Docker socket. Its initial full Maven attempt compiled successfully but produced 31 dependency errors out of 101 tests; eight additional security-context defects found in the first attempt were fixed. Those local errors are historical diagnostics, superseded by real-service CI results below. No test was weakened, removed or skipped to obtain a pass.

The local runtime was Node 26.15.0 and IntelliJ's Java 25.0.5.1, compiling to Java release 21. GitHub Actions runs the target Java 21 and Node 22 versions with PostgreSQL 17.12, Keycloak 26.8.2 and the configured S3-compatible service.

[Complete CI run 49264870135](https://github.com/Awambeng/kamerbiz/actions/runs/49264870135) passed all jobs on `cc71fee`: backend, frontend, browser/workload/recovery, repository dependency/secret scan and both image scans. The final refund precision change also passed every CI job in [run 49265828358](https://github.com/Awambeng/kamerbiz/actions/runs/49265828358) on `9bcd646`. Its Java CodeQL autobuild hit Maven Central HTTP 429; the subsequent `0c8322a` workflow change restores Java 21 and the verified Maven cache for analysis. Both Java and TypeScript analysis now pass in [CodeQL run 49267396148](https://github.com/Awambeng/kamerbiz/actions/runs/49267396148) on `0c8322a`. Measurements below come from run 49265828358.

| Check                                               | Executed result                                                                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full backend `mvn -B --no-transfer-progress verify` | **102 tests passed; zero failures, errors or skipped tests.** Compilation, packaging, Spotless, clean migration, populated upgrade and JaCoCo report passed on Java 21. |
| Frontend assertions                                 | **42/42 pass** locally after the decimal refund fix. The frontend CI job also passes on Node 22.                                                                        |
| TypeScript/Vite production build                    | Passed locally and in CI.                                                                                                                                               |
| Formatting / Markdown                               | Passed; document formatting is checked again before the documentation checkpoint.                                                                                       |
| Four Playwright real-service journeys               | **4/4 pass in 32.1 seconds** on `9bcd646`, including the final decimal refund change.                                                                                   |
| Concurrent commerce workload                        | **32/32 journeys pass**, exact stock decrement, 32 payable commissions totaling 8,000 XAF; current-version measurements below.                                          |
| PostgreSQL backup/restore                           | Passed using the production scripts and a new isolated database; financial and migration totals match.                                                                  |
| npm dependency audit                                | Four low development-tool findings; zero moderate/high/critical npm findings.                                                                                           |
| Trivy repository vulnerability and secret scan      | Passed locally and in CI; zero high/critical dependency findings and no detected secrets.                                                                               |
| Web/API image build and Trivy high/critical scan    | Both passed in CI after security updates.                                                                                                                               |
| CodeQL                                              | Java and TypeScript analysis passed in run 49267396148 after the verified-cache fix.                                                                                    |
| Shell syntax / Git whitespace                       | Passed.                                                                                                                                                                 |

Measured Java coverage from the complete 102-test CI run:

| Scope                       |                      Lines |                  Branches |
| --------------------------- | -------------------------: | ------------------------: |
| All Java production classes | 2,010 / 2,310 (**87.01%**) |    529 / 830 (**63.73%**) |
| Application service classes | 1,240 / 1,414 (**87.69%**) | Not aggregated separately |
| CommissionService           |     160 / 167 (**95.81%**) |    See full JaCoCo report |
| AgentNetworkService         |     125 / 128 (**97.66%**) |    See full JaCoCo report |
| OrderRefundService          |       93 / 95 (**97.89%**) |    See full JaCoCo report |
| OrderService                |     255 / 278 (**91.73%**) |    See full JaCoCo report |

Service line coverage exceeds the 85% target as a Java measurement. JaCoCo does **not** measure PostgreSQL trigger coverage. Real database assertions separately verify calculation snapshots, refunds, transitions, duplicate settlement and concurrency. Branch coverage still has room to improve; percentages do not establish exhaustive financial or security correctness.

## Browser scenario coverage

The four journeys exercise actual UI, API, database, identity and object storage together. The table maps the original 25 scenarios without claiming that four tests exhaust every variation.

| Master scenario                                                                                                     | Evidence and limits                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–7 Vendor setup, products, checkout, evidence, verification, fulfilment, tracking                                  | Automated end to end; pickup completion is the browser path. Additional delivery transitions have backend assertions.                                                            |
| 8–16 Independent agent, marketplace, referral sharing, attribution, earnings, eligibility, payout and agent history | Automated end to end with a mobile guest, independent identity contexts and real private evidence retrieval.                                                                     |
| 17 Cancellation/refund reversal                                                                                     | Full post-payout merchandise refund and reversal in the browser; partial refunds, stock returns and cancellation also have real-database assertions.                             |
| 18 Unauthorized resource access                                                                                     | Backend authorization/tenant integration assertions. Browser identity contexts are separate; this does not exhaust every endpoint/role pair.                                     |
| 19 Concurrent purchases                                                                                             | Browser HTTP requests race for the same stock; one succeeds and one receives 409. Backend reservation assertions also pass.                                                      |
| 20 Duplicate operations                                                                                             | Browser checkout replay returns the same order; database assertions exercise commission uniqueness and concurrent payout replay.                                                 |
| 21 English and French                                                                                               | French landing/navigation/accessibility and guest tracking plus English commerce. Every vendor/agent workflow has not been run entirely in French.                               |
| 22 Desktop and mobile                                                                                               | Desktop workspaces and phone storefront/checkout/tracking; selected overflow/accessibility checks pass. Physical affordable Android devices and slow networks remain unverified. |
| 23–24 Moderation and suspension                                                                                     | Browser administrator hides/restores a product, suspends/reactivates a vendor and verifies restricted requests fail with an existing session.                                    |
| 25 Invalid/malicious input                                                                                          | Invalid quantity, backend image/CSV validation, request validation and authorization tests pass. This is not a complete malicious-input or DAST campaign.                        |

## Performance and recovery measurements

The current-version smoke run in CI used four concurrent clients, eight journeys each, one synthetic vendor, 24 catalogue items and 185,081-byte synthetic JPEG receipts. It completed 32 journeys in **2.405 seconds**, or **13.305 journeys/second**. Every sale reached completion and generated the expected commission.

| Operation                 | Interface | Samples | Median ms | p95 ms | Maximum ms |
| ------------------------- | --------- | ------: | --------: | -----: | ---------: |
| Storefront browse         | HTTP      |      32 |     20.13 |  34.31 |      34.78 |
| Agent offer search        | Service   |      32 |      7.94 |  22.08 |      22.46 |
| Referral click            | HTTP      |      32 |     17.50 |  42.08 |      49.30 |
| Attributed checkout       | HTTP      |      32 |     48.64 | 224.29 |     244.29 |
| Receipt upload            | HTTP      |      32 |     61.77 | 385.20 |     387.76 |
| Vendor review             | Service   |      32 |     26.36 |  48.81 |      92.66 |
| Ready for pickup          | Service   |      32 |     12.18 |  20.82 |      27.23 |
| Completion and commission | Service   |      32 |     14.27 |  21.09 |      21.88 |
| Vendor report             | Service   |      32 |      9.60 |  17.55 |      20.28 |
| Agent metrics             | Service   |      32 |      4.95 |  12.82 |      13.48 |

This is a short GitHub-hosted `ubuntu-latest` smoke measurement on Java 21/Spring Boot 4.2.0 with local Docker PostgreSQL/S3 dependencies. Exact allocated CPU/RAM were not recorded. Service rows bypass HTTP authentication transport while retaining service authorization and database transactions. Browser rendering, identity login, public TLS, mobile network latency, sustained load, large datasets and memory-leak behavior are outside this measurement. It is not a production capacity estimate or a valid hardware-controlled comparison with the older 8 December measurements.

The backup/restore rehearsal passed and compared these persisted totals in the source and restored database. The timer uses whole-second timestamps: the final run reported zero elapsed seconds and an earlier run reported one second, so these measurements do not establish a precise recovery duration:

- 34 orders: 86,000 XAF original value and 1,200 XAF recorded refunds.
- 34 order lines, 37 units and 86,000 XAF merchandise value.
- 33 commissions: 8,300 XAF originally earned and 8,000 XAF current balance.
- One 300 XAF payout and one matching 300 XAF allocation.
- 21 successful Flyway migration records.

This validates a small synthetic PostgreSQL restore, not a production recovery-time or recovery-point commitment. S3 bucket recovery and Keycloak database recovery still need operator rehearsal.

## Requirement status and remaining work

“Implemented and verified” below refers to the stated automated scope, not every possible production condition. Incomplete requirements prevent declaring the full master request finished.

| Requirement               | Status                                               | Remaining limits / next task                                                                                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 Accounts              | **Incomplete**                                       | Registration/login, concurrent first identity and local suspension/authorization are tested. Verify production email verification/recovery delivery and account-console editing. Deletion currently locks the account; approve and implement/operator-execute erasure and retention follow-through. |
| 5.2 Vendor workspace      | **Implemented and verified, core scope**             | Creation, persisted settings, products/import/images, payments and reporting have automated coverage. Finish the control-by-control usability review. Custom domains have no automated self-service provisioning.                                                                                   |
| 5.3 Guest storefront      | **Implemented and verified, core scope**             | Actual guest checkout, evidence, tracking, stock concurrency and retries pass. Complete physical-device/slow-network and all delivery-path browser checks.                                                                                                                                          |
| 5.4 Payments              | **Implemented and verified, core scope**             | Manual review, rejection/retry logic, private storage and refund/duplicate indicators are tested. Verify actual production storage bucket policy. Uploaded screenshots never automatically verify funds.                                                                                            |
| 5.5 Agent marketplace     | **Implemented and verified, core scope**             | Independent registration, cross-vendor discovery, referral generation/sharing and ledger/payout views pass. Actual posting to external social platforms is outside the application and was not performed.                                                                                           |
| 5.6 Vendor terms          | **Implemented and verified**                         | Fixed/percentage validation, enabled promotions and immutable historical snapshots have real-database assertions.                                                                                                                                                                                   |
| 5.7 Attribution           | **Implemented and verified, documented scope**       | Last valid product/browser referral, expiry, repeat/multi-vendor purchases and self-referral guards have integration coverage. No cross-device promise; guests using another phone cannot be reliably identified.                                                                                   |
| 5.8 Commissions           | **Incomplete against full master scope**             | Current MVP lifecycle, rounding, refunds, returns and settlement pass. Separate discount/tax features are absent; ADR 0005 defines the current merchandise calculation basis. SQL trigger coverage is not a JaCoCo percentage.                                                                      |
| 5.9 Payouts               | **Implemented and verified**                         | Tenant/agent scopes, allocations, replay/concurrency, exact amounts and disputes pass. External transfers remain vendor assertions requiring reconciliation.                                                                                                                                        |
| 5.10 Administration       | **Incomplete**                                       | User/product moderation, suspension, oversight, audit and disputes are implemented/tested. General platform configuration management is absent.                                                                                                                                                     |
| 5.11 Notifications        | **Implemented, production delivery unverified**      | Transactional inbox and eligible-recipient/retry assertions pass. Verify real SMTP/TLS and Keycloak verification/reset email delivery.                                                                                                                                                              |
| 5.12 Analytics            | **Incomplete against full master scope**             | Persisted vendor/agent aggregates and eight administrative cards exist. Add a clearly defined active-vendor metric and verify the full requested report set against representative data.                                                                                                            |
| 6 Interface/languages     | **Incomplete**                                       | Selected bilingual, accessibility, mobile and desktop checks pass. Exhaustive French/control/keyboard review, all-page accessibility and affordable-device/slow-network testing remain.                                                                                                             |
| 7 Security                | **Incomplete review**                                | Backend scopes, JWT validation, CodeQL, secret/dependency/image scans and race tests pass in the tested scope. Complete OWASP review, DAST, production policy checks and scans of separately operated identity/database/storage images.                                                             |
| 8 Database                | **Implemented and verified, PostgreSQL scope**       | Clean migration, representative populated upgrade, constraints and synthetic financial restore pass. Establish production backup retention and rehearse identity/object recovery.                                                                                                                   |
| 9 Testing                 | **Incomplete against full master scope**             | 102 backend tests and 42 frontend tests pass; the complete browser regression is green after the final refund fix. Additional negative/recovery paths and the remaining exhaustive scope above still need coverage.                                                                                 |
| 10 Performance            | **Incomplete capacity evaluation**                   | Current-version smoke measurements are real. Run longer realistic-volume/network tests and inspect query plans, resource growth and production proxy behavior.                                                                                                                                      |
| 11 Operations             | **Implemented, production rehearsal unverified**     | Images/builds, proxy/profile, health and scripts exist and PostgreSQL recovery passes. Production DNS/TLS, SMTP, secret provisioning, monitoring, object/identity recovery and rollback rehearsal require the intended host/operator.                                                               |
| 12 CI/CD                  | **Implemented and verified checks; DAST unverified** | CI performs builds, tests, migrations, browser journeys, coverage and scans. DAST is absent; branch-protection configuration was not verified. No automatic production deployment was added.                                                                                                        |
| 13 Documentation          | **Updated; remaining operational policies blocked**  | README, workflow/API guides, checklist, operations and this report describe actual behavior. Fill approved retention/support/deployment-specific details before launch.                                                                                                                             |
| 14–17 Delivery/acceptance | **Incomplete**                                       | Signed, signed-off focused commits are pushed to the feature branch and existing draft PR, with current test evidence and remaining gates recorded. No merge, deployment or production readiness claim.                                                                                             |

## Vulnerabilities and business decisions

The initial image scans found four critical/two high Nginx findings and four high glibc package findings (CVE-2026-136270). Patched images now pass the same high/critical gate. No high/critical finding remains in the successfully scanned application artifacts at that checkpoint; unscanned production configuration and separately operated infrastructure are not cleared by that statement.

npm still reports four **low**, development-only findings in `katex`, `micromark-extension-math`, `markdownlint` and `markdownlint-cli2`. npm proposes a major rollback of the Markdown toolchain, which was not forced. GitHub's push response separately reports 114 alerts on `master` (11 critical, 45 high, 48 moderate, 10 low). Those are not this feature branch's scan results. The unauthenticated local GitHub CLI could not retrieve individual default-branch alerts; do not infer that the default branch is safe or merge it into a deployment without rescanning.

Decisions still required before real accounts/orders: retention/erasure periods and backup handling; deletion/dispute owner and response deadlines; browser attribution privacy notice; support contact; hosting, TLS, SMTP and backup ownership. These affect personal data and operations and were not invented. Post-payout refunds require vendor/agent reconciliation outside KamerBiz.

## Reproduce and resume

1. Read this report and `pilot-readiness.md`; keep the existing implementation. Do not repeat the completed agent/commission/refund work or the fixed CI defects.
2. Use Java 21, Node 22, Docker/Compose and locked web dependencies. Run `mvn -B verify` against a dedicated disposable PostgreSQL database, never an operating database. Default storage tests use Testcontainers; see `pilot-operations.md` for explicit isolated endpoint overrides.
3. In `apps/web`, run `npm ci`, `npm run build`, `npm run format:check` and `npm run markdown:check`. `npm test` includes catalogue, storefront, dashboard, network and refund amount assertions.
4. Run `RUN_COMMERCE_WORKLOAD=true bash infra/test/run-browser.sh` for the isolated real-service journeys, workload and recovery rehearsal. The container project and volumes are separate from development. Do not point fixtures at production.
5. Run `python3 infra/test/coverage-summary.py` after `mvn verify`. Inspect financial SQL assertions separately from the Java coverage numbers.
6. Build and scan both application images, run CodeQL and verify actual production evidence bucket access. Continue the explicitly incomplete items in the requirement table, especially policy and production rehearsals.
7. Update draft PR #27 with the latest evidence; keep issue #26 open until its acceptance gates pass. Obtain review before any merge and separate authorization before deployment.

Local command details: Maven used `-Dmaven.repo.local=/tmp/kamerbiz-m2`; Spotless was checked with `mvn -N com.diffplug.spotless:spotless-maven-plugin:3.11.0:check`; npm audit used `npm audit --json`; local Trivy 0.77.0 ran `trivy fs --scanners vuln,secret --severity HIGH,CRITICAL --exit-code 1 .`. Local logs are preserved under ignored `target/regression-2026-12-14/`. Authoritative remote output is linked through the CI run and PR.

Deployment environment variables, image build commands, TLS, operator access, backup and rollback instructions are in [pilot operations](pilot-operations.md). No data was deleted from an existing operating database. Recovery creates a new synthetic database in the isolated container.

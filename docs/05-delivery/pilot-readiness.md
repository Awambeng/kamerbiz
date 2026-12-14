# Controlled pilot implementation checklist

**14 December 2026 checkpoint: incomplete; pilot approval withheld.** Continue from `feat/26-pilot-readiness`. The [regression report](regression-2026-12-14.md) records current results, requirement status and the exact remaining work. Earlier implementation and workload measurements are historical evidence, not a passing regression for the current dependency versions.

Work item [#26](https://github.com/Awambeng/kamerbiz/issues/26). Baseline checkout commit `0726569` adds reservations beyond master. Existing review decisions in issues #10, #15, #17, #19 and #22 govern identity, products, orders, payments and vendor reporting.

| Requirement                    | Baseline and work to verify                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 Accounts                   | Keycloak PKCE, registration, recovery and local synchronization exist. Verify concurrent first login, suspension, role authorization, admin controls, recovery email and deletion policy. |
| 5.2 Vendors                    | Existing onboarding, product CRUD/import/images, business roles, order inbox and payment settings. Add promotion and payout controls and test tenant isolation.                           |
| 5.3 Storefront                 | Existing single-store checkout and stock reservation. Verify replay, concurrent stock, bilingually rendered shopping and real guest tracking.                                             |
| 5.4 Payments                   | Existing reference/image submission, manual vendor review and private receipt retrieval. Verify resubmission, duplicate indicators, refunds and access controls.                          |
| 5.5–5.8 Agents and commissions | Implement independent agent enrollment, marketplace, opaque links, 30-day product attribution, historical calculation, reversal/dispute and transaction-safe settlement.                  |
| 5.9 Payouts                    | Implement direct vendor payment recording, scoped history, immutable allocations and retry handling.                                                                                      |
| 5.10 Administration            | Implement explicit admin checks, recorded moderation, oversight, aggregate data and suspension.                                                                                           |
| 5.11 Notifications             | Implement transactional in-app delivery and assess email delivery, retry and configuration.                                                                                               |
| 5.12 Analytics                 | Verify persisted aggregates, period, revenue and obligations; distinguish measurements from estimates.                                                                                    |
| 6 Interface                    | Retain existing brand and English default. Verify French, keyboard controls, error states and phone viewports.                                                                            |
| 7 Security                     | Review authorization, JWT, evidence privacy, production secrets, dependency findings and race conditions.                                                                                 |
| 8 Database                     | Add forward migrations; verify clean and populated upgrade, constraints and restore.                                                                                                      |
| 9 Testing                      | Run Java, React, database and storage tests, actual browser workflows and critical logic coverage.                                                                                        |
| 10 Performance                 | Run synthetic isolated workload. Record latency, throughput, configuration and limits.                                                                                                    |
| 11 Operations                  | Add images, reverse proxy, production profile, health, backup/restore and rollback instructions.                                                                                          |
| 12 CI                          | Verify test execution, static checks, images and scanning.                                                                                                                                |
| 13 Documentation               | Reconcile implemented contracts, operator and participant workflows with product documents.                                                                                               |
| 14–17 Delivery                 | Use focused commits and draft PR. Record unverified checks and pilot blockers before sign-off.                                                                                            |

## Baseline

The React tests passed 29/29 and the production bundle built. GitHub history shows checkout and payments landed separately from the initial design. The running development stack already had persistent volumes. Browser and load testing use independent ports and volumes.

## Current execution checklist

- [x] Read the original master request, checklist, implementation history, issue #26 and draft PR #27.
- [x] Preserve existing implementations and continue on the requested branch.
- [x] Repair Spring Boot 4 security test contexts and migration-test pooled-schema contamination.
- [x] Connect bilingual vendor commission disputes and persisted administrative sales/dispute metrics.
- [x] Add six workspace, four decimal-refund and one real-database storefront persistence regressions.
- [x] Remove floating-point subtraction from remaining refund/delivery limits.
- [x] Execute 42 frontend assertions and production compilation successfully.
- [x] Execute full backend regression on Java 21: 102 tests pass, zero failures/errors/skips.
- [x] Verify target Node 22 frontend builds and assertions in CI.
- [x] Execute all four Playwright journeys against actual PostgreSQL, Keycloak and object storage.
- [x] Verify clean/populated migrations, financial concurrency and private evidence workflows in the tested scope.
- [x] Execute production PostgreSQL backup/restore scripts against synthetic financial history in a new isolated database.
- [x] Record Java application-service line coverage: 87.69%; SQL triggers remain outside JaCoCo measurement.
- [x] Patch confirmed Nginx/glibc vulnerabilities and pass both application image scans.
- [x] Pass repository dependency/secret scans and CodeQL; retain four low npm development-tool findings explicitly.
- [x] Repair browser service initialization, cleanup/diagnostics, form labels and Maven cache collisions.
- [x] Run the current-version 32-journey workload and record real measurements and limits.
- [x] Repair existing frontend/document formatting failures.
- [x] Record the final refund precision commit's successful complete CI/browser/workload/recovery results.
- [x] Verify the final Java and TypeScript CodeQL rerun after caching Java 21 dependencies.
- [ ] Complete exhaustive bilingual/accessibility/control and affordable-device/slow-network review.
- [ ] Complete security/DAST and realistic-volume performance evaluation beyond smoke coverage.
- [ ] Rehearse production proxy, SMTP, object/identity recovery and rollback on the intended host.
- [ ] Resolve retention/deletion/support ownership and additional implementation gaps in the requirement matrix.
- [x] Update draft PR #27 with the final checkpoint and explicit remaining gates.
- [ ] Obtain required review; do not merge or deploy without authorization.

The local Docker socket remains inaccessible to this execution session. Successful real-service regression runs in GitHub Actions; local dependency errors are documented as historical diagnostics in the report.

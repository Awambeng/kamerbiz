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

- [x] Read the original master request, existing checklist, implementation history, issue #26 and draft PR #27.
- [x] Preserve existing implementations and continue on the requested branch.
- [x] Reproduce and repair the Spring Boot 4 security test context failures.
- [x] Connect vendor commission disputes to the existing authorized backend endpoint.
- [x] Add six workspace regressions covering permissions, translations, dispute requests and payout requests.
- [x] Extend the real-service browser journey with vendor dispute reporting (execution blocked).
- [x] Register browser runner cleanup immediately after API startup.
- [x] Repair existing frontend/document formatting failures.
- [x] Execute frontend assertions and production compilation: 38/38 tests pass.
- [x] Execute the entire backend suite: 101 tests, 70 pass, 31 dependency errors, zero assertion failures, zero skipped.
- [x] Execute dependency audit: four low findings in development tooling; zero moderate/high/critical npm findings.
- [ ] Run Java 21 and Node 22 verification on the target runtime versions.
- [ ] Restore access to the isolated Docker stack and rerun all backend tests successfully.
- [ ] Execute the four complete Playwright journeys against PostgreSQL, Keycloak and object storage.
- [ ] Verify clean and populated migration, backup/restore, financial concurrency and evidence privacy on real services.
- [ ] Reach and document critical business logic coverage target; the current partial run does not establish it.
- [ ] Scan backend dependencies, secrets and both built container images; resolve any high/critical findings.
- [ ] Re-run performance testing against current versions and representative data.
- [ ] Close implementation and operator policy gaps listed in the report before admitting real users.
- [ ] Update draft PR #27 with the new checkpoint and obtain required review; do not merge or deploy without approval.

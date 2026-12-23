# Controlled pilot implementation checklist

**Production pilot approval remains pending.** The [14 December regression report](regression-2026-12-14.md) records the earlier baseline. The pilot branch now also includes sales downloads, shop teams and a customer workspace. The [manual testing guide](manual-pilot-testing.md) covers the owner and teammate workflows. The remaining production-environment checks are listed below.

**Current regression reference:** [PR #56](https://github.com/Awambeng/kamerbiz/pull/56) records the validated revisions and complete check rollup. The latest completed baseline passed 222 backend tests, 58 frontend tests and all 18 browser journeys. All 10 PR checks passed, including the separate CodeQL security gate. The guided manual document contains 391 distinct case identifiers. See the [current feedback and validation notes](test-feedback-2026-12-22.md) for subsequent changes. Dated checkpoints below retain their historical counts; they are not the latest totals. Manual owner acceptance and production-environment gates remain pending.

Work item [#26](https://github.com/Awambeng/kamerbiz/issues/26). Baseline checkout commit `0726569` introduced reservations. Existing review decisions in issues #10, #15, #17, #19 and #22 govern identity, products, orders, payments and vendor reporting.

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

The isolated local Docker stack now supports PostgreSQL, Keycloak and object storage regression runs. Earlier Docker access errors are historical diagnostics.

## 16 December 2026 local regression

All 112 backend tests, 44 frontend tests and five Playwright journeys passed. The team journey used separate owner and manager browser sessions to verify invitation acceptance, grant changes and removal. The commerce journey exercised customer history and both CSV downloads. Database integration tests covered contact correction, consent, shared numbers, refunds, follow-up eligibility and monthly metrics.

The synthetic workload completed 32 orders with four workers in 2.312 seconds. The isolated restore matched the source database on the checked commerce, team, preference, follow-up, customer and migration aggregates. This run exercised local infrastructure. Real invitation email delivery, recipient-side WhatsApp delivery, production deployment and production-volume CRM performance remain unverified.

## WhatsApp integration checkpoint

The optional Cloud API integration adds encrypted shop credentials, approved template checks, explicit order-summary requests, scheduled consent-based follow-ups, owner controls and signed delivery/opt-out callbacks. The operator must complete [WhatsApp setup](whatsapp-setup.md) before live sending is available.

Local regression passed 119 backend tests, 44 frontend tests and all five browser journeys. Provider tests cover encryption, payloads, deduplication, consent rechecks, pause/resume, unknown send outcomes, callback signatures, status ordering and inbound opt-out. Browser checks use a simulated connection for automation controls and previews. The 32-order workload completed in 2.862 seconds with four workers. A separate synthetic restore rehearsal includes populated WhatsApp consent and cancelled-message records.

Live Meta account connection, template approval, number compatibility, billing, actual delivery and opt-out replies remain unverified pending external setup.

## Product galleries and shop identity checkpoint

The shop header groups the logo, name, location and description, with logo previews scaled to fit their frames. Products support up to ten ordered photos through the Photos dialog. The first photo remains the cover used by existing catalogue and referral views. The storefront adds thumbnail, arrow, keyboard and native swipe navigation.

The gallery regression passed 121 backend tests, 44 frontend tests and five browser journeys. The browser journey uploaded two photos, changed the cover, reloaded the catalogue and navigated the shopper gallery. Database checks covered persistence, stale edits, ownership, duplicate/oversized lists and cleanup references. The 32-order workload completed in 2.662 seconds with four workers. Restore checks matched the populated gallery table and existing financial history.

## First-sale setup checkpoint

Owners now have a bilingual checklist in Overview with direct links to shop details, products, payment settings and orders, plus store-link copying with a manual fallback. Readiness comes from saved shop data and a completed, verified order with positive value after refunds. Fully completed checklists collapse. Managers, staff and agents retain their existing dashboards. The manual guide adds FS01–FS12 and the feature guide and roadmap reflect the implementation.

Local regression passed 123 backend tests, 44 frontend tests and six browser journeys. New database checks cover shop isolation, owner-only access, missing contact details, unavailable products, disabled payment methods and qualifying sales after refunds. The browser journey covers saved progress, reloads, clipboard fallback, request failures, completed-state collapsing and French. The full commerce journey verifies that a real completed sale advances progress. The phone accessibility check also found and corrected insufficient contrast in the existing low-stock label. Responsive assertions wait for the browser to finish layout after a viewport change.

The synthetic workload completed 32 orders with four workers in 3.031 seconds. The isolated restore rehearsal verified matching checked commerce, customer, team, messaging, gallery and migration aggregates. Frontend/document formatting and Markdown checks passed.

The 12 new manual cases are documented for later acceptance testing; they have not been executed as a manual acceptance session. Live Meta delivery, real SMTP delivery and production deployment remain outside this local verification.

## 18 December 2026 physical-sales checkpoint

Owners and managers can record a paid shop sale from Orders, using shared inventory, order history, sales reports and refund controls. The review shows current prices and optional agent earnings before payment and handover confirmation. Stable agent codes support qualifying shop purchases without recording referral clicks. Original receipts retain payment method, reference and recorder; a request key protects retries, including a simulated lost response recovered after a same-tab reload. Shop sales appear in Orders and the Orders CSV. Customer matching excludes anonymous shop purchases from CRM while retaining financial totals.

The scope, API, schema, attribution decision and workflow guides have been updated. The manual guide adds PS01–PS20. These manual cases are prepared for later owner acceptance testing, not recorded as a completed manual session. Shop-sale confirmation records a merchant assertion about an external payment and handover. It does not establish provider authenticity or initiate a transfer. Live WhatsApp, SMTP and production deployment acceptance remain pending.

Final local regression passed 135 backend tests, 44 frontend tests and all seven browser journeys. Twelve new database tests cover cash and Mobile Money, anonymous and identified customers, exact decimal serialization, stable codes, mixed commission baskets, refunds and payouts, stale quotes, invalid agents, role/shop isolation, duplicate references and concurrent last-unit reservations. The new browser journey previews agent earnings, loses a committed response, reloads and retries the same request, records a refund, completes a French phone-width Mobile Money sale and verifies customer history and CSV output. The manager journey verifies the sale action is available without the export grant.

The accessibility pass corrected existing table-header contrast and sidebar accessible-name mismatches. It checks active modal content separately from the inert backdrop, and checks the undimmed Orders page as well. Phone review includes a long transaction reference. The synthetic workload completed 32 orders with four workers in 2.273 seconds. The restore rehearsal matched all checked aggregates, including 25 populated shop receipts and 30 successful migrations. Frontend/document formatting and Markdown checks passed. A read-only local QA smoke opened the new form without browser errors or changing stock/orders.

## 18 December 2026 commission settlement checkpoint

Owners now configure on-request, daily, weekly or monthly payment dates under Agent commissions. Existing shops default to on request. First-payable timestamps and assigned deadlines are preserved; new schedules date currently undated payable entries from today without moving existing promises. Both dashboards show due dates and overdue collectible balances. Monthly days 29–31 clamp to shorter month ends. Partial balance payouts continue to select whole commissions.

Original transfer records now have a separate payee acknowledgement state. Agents can confirm receiving the full amount, report a problem, later confirm, or report a new problem. Responses are versioned, idempotent and audited. A new problem appends evidence even when an allocation is already disputed; original transfer amounts and dates never change. Confirmation does not resolve commission disputes. Owner notifications link to a protected focused payout view. Receipt history expands across the full table width on phones, with readable links to settled commissions.

Final local regression passed 145 backend tests, 44 frontend tests and eight browser journeys. Ten new database tests cover calendar boundaries, leap years, policy changes, protected deadlines, on-time versus overdue balances, partial balance payouts, online qualification, receipt responses, refunds, full-length discrepancy reasons, authorization and concurrent/idempotent writes. The browser journey covers weekly and daily settings, matching dashboard dates, a lost response followed by an identical retry, confirmation and dispute cycles, owner notification links, French monthly settings and phone accessibility/history layout. Existing commerce journeys still pass.

The synthetic workload completed 32 orders with four workers in 2.729 seconds. The database restore rehearsal matched the checked aggregates, including payment deadlines, receipt states and response history. Formatting and Markdown checks passed. CS01–CS20 are documented for later manual acceptance and have not been recorded as an exhaustive manual session. Live Meta/SMTP delivery, production deployment and broad device/security/load checks remain outside this local verification. External transfers remain manual. Automatic transfers, overdue reminder delivery and split payments against one commission are not implemented.

## 18 December 2026 personal agent storefront checkpoint

Enrolled agents now create a draft with a stable public link, edit its name/introduction, upload an optional validated photo, select and order up to 100 products across participating shops, and publish/unpublish. The public English/French page shows the actual seller, search and pagination. It hides unavailable products and private commission/payout information. Agent suspension hides the page and photo; unavailable seller owners are also excluded from offers, collections and new referral visits. Product selection uses the existing referral checkout and preserves historical financial records. Revision checks and agent-scoped serialization protect edits.

Local regression passed **158 backend tests**, **44 frontend tests** with TypeScript/Vite compilation, and **all eight browser journeys**. Thirteen new database tests cover draft/publication state, ownership, stable/unique slugs, stale edits, input/selection limits, ordering, search/pagination, multiple sellers, suspension, public privacy and photo validation/resizing/removal. The expanded browser commerce journey creates and publishes a storefront, uploads a photo, reloads its editor, checks French/mobile/accessibility, follows the public product link, and completes the existing attributed purchase, payout and refund. An initial browser test raced the asynchronous product navigation; the test now waits for the product URL before scanning accessibility, and the complete suite passed afterward.

The 32-order, four-worker synthetic workload completed in **2.671 seconds**. Database recovery matched the checked aggregates, including populated storefronts, selections, photo lengths/revisions and exact photo checksums, with 32 successful migrations. Formatting, Markdown and Git whitespace checks passed. Application-service Java line coverage measured **89.12%**; PostgreSQL triggers remain outside JaCoCo measurement.

The API image removes an unused inherited Go helper rather than suppressing its vulnerability findings. The user changed the repository to public after private-repository CodeQL uploads were refused. Final-commit CI and CodeQL results are tracked on [PR #36](https://github.com/Awambeng/kamerbiz/pull/36); local results alone do not establish passing remote checks.

The manual guide now contains 265 distinct cases, adding AS01–AS20 with instructions and expected outcomes. These are prepared for later owner acceptance and have not been marked as a completed manual session. Live Meta/SMTP, broad affordable-device/slow-network/security/load evaluation and production deployment/recovery approval remain pending. Mixed-seller checkout, automatic external transfers and self-service Meta onboarding are outside this implementation.

## 18 December 2026 Google and owner-verification checkpoint

Google authentication is integrated through Keycloak, including registration-page provider choices and the existing branded login page. Business/agent entry paths and local issuer/subject identities are preserved. The setup helper refuses unsafe automatic linking, missing confirmation/reauthentication and disabled parent-flow bypasses. The real Google provider stays disabled until OAuth credentials are configured. Its browser regression uses a local synthetic OIDC provider, not Google's live service.

Owner/shop verification now supports DISABLED, TEST and LIVE modes. An owner submits legal name, ID front/back and shop-connection evidence with notice consent. Images are validated, bounded, stripped of source metadata and encrypted with AES-256-GCM in private PostgreSQL records. Dedicated reviewers need both administrator and reviewer grants, cannot decide associated shops, and must open all three current documents before approving. Decisions, successful document access, withdrawal, expiry and profile-change invalidation are audited. Each application snapshots its accepted retention period so later configuration cannot extend it. Expiry/withdrawal clears evidence and legal name; account deletion also revokes verification. Only qualifying live approvals produce a public badge. Optional enforcement applies this requirement to new agent offers/referrals/collections while preserving prior financial snapshots.

Final local validation passed **181 backend tests**, **46 frontend tests on Node 22**, **four Python setup-safeguard tests** and **all ten real-service browser journeys**. New coverage comprises twenty real-database verification cases, three image/encryption/configuration cases, two public-badge rendering cases and two integrated browser journeys. Browser assertions cover new Google-compatible owner/agent signup, explicit linking and incorrect/correct existing credentials, cancellation, fictional-document submission, all three private reviewer previews, approval, owner status/reload, French phone-width accessibility, withdrawal and resubmission. Initial browser failures were address/menu locators; corrected journeys pass. A runner edit during execution interrupted one follow-up stage; the complete frozen command was rerun successfully afterward.

The final four-worker workload completed 32 orders in **2.961 seconds**. Database recovery matched checked aggregates and encrypted-document/photo checksums with **34 successful migrations**, including populated retained verification evidence and audit history. Java application-service line coverage measured **89.04%**; database triggers remain outside JaCoCo. Formatting, Markdown, shell syntax and Git whitespace checks passed. Remote checks for the final signed commit are tracked on [PR #36](https://github.com/Awambeng/kamerbiz/pull/36).

The manual guide now has **293 distinct cases**, adding GV01–GV28. Setup, API, schema, scope, privacy and ADR documents are updated. These manual cases have not been executed as an owner acceptance session. Real Google credentials/consent/redirects, actual identity-review operations, legal/privacy acceptance, production key recovery/TLS/encrypted temporary storage/backup expiry and existing Meta/SMTP/production gates remain unverified. Tests used fictional evidence exclusively. No government validation, biometric/liveness assurance, automated review or mixed-key rotation is claimed. No merge or deployment was performed.

## 21 December 2026 reminders, weekly review and sharing checkpoint

Owners and enrolled agents receive grouped in-app commission reminders for collectible scheduled balances, with due-tomorrow/today delivery and weekly continuing-overdue reminders. Account preferences independently disable payment reminders and owner weekly notices. Database locking, unique notice keys and transactional notification writes prevent duplicate scheduling. Current permissions and balances are rechecked when notices are read. These new kinds never enter the generic email queue and never initiate transfers or WhatsApp sends.

Owner Overview adds a completed Monday–Sunday weekly review in Africa/Douala, comparison with the preceding week and separate current payment/stock/commission attention. Historical week navigation survives refresh. Financial figures follow existing verified-order/delivery/refund reporting rules. Managers, staff and agents cannot read this owner financial summary.

Agents can generate a sharing kit with a read-only caption and branded PNG containing a referral QR. Caption and image use the same server-controlled price/seller snapshot. Checkout still checks current prices and availability. Generating a card creates no click or commission. Managed photos use bounded, timed storage reads; external, malformed and unavailable images fall back safely. Rendering concurrency is bounded. English/French cards are tested by decoding their QR; the API runtime image installs fonts needed by Java rendering. The Google button's adaptive theme adjustment is included in this update.

Final local regression passed **203 backend tests**, **46 frontend tests on Node 22**, **four Python setup checks** and **all ten real-service browser journeys**. New backend coverage includes grouping, due dates, overdue cadence, opt-outs, current permissions, resolved balances, weekly periods, scheduler contention/retry, stale preference writes, HTTP validation/authentication, in-app-only delivery, authoritative sharing prices, QR decoding, long Unicode names, image failure/unsafe URLs and concurrent rendering. Browser journeys now include the PNG download, phone accessibility, persisted reminder switches and weekly-summary navigation/reload. Initial caption-label and unread-badge locator failures were corrected before the successful complete rerun. Formatting, Markdown, shell syntax and whitespace checks pass.

The four-worker workload completed **32 orders in 3.501 seconds**. The restore rehearsal passed in **3 seconds**, matching checked monetary/stock/account aggregates, preference revisions, reminder/weekly notice and notification counts, and retained encrypted-document/photo checksums across **35 successful migrations**. This is an isolated synthetic workload, not a production capacity or recovery approval. Final-commit remote checks are tracked on [PR #36](https://github.com/Awambeng/kamerbiz/pull/36).

The manual guide contains **332 distinct cases**, adding AT01–AT15, WR01–WR10, SK01–SK12 and RC01–RC02 with steps, expected results and explicit operator prerequisites. README, scope, roadmap, API, schema and workflow guides are updated. Manual owner acceptance, live Meta/SMTP and broad affordable-device/slow-network/security/load evaluation remain pending, as do live privacy/reviewer operations and production deployment/key recovery/backup-expiry approval. Google browser automation uses a synthetic provider; the user's successful local Google setup is not a production OAuth acceptance test. No real IDs, automatic transfers, merge or deployment were used for this regression.

### French homepage action layout follow-up

The agent-registration button and workspace link now sit in a wrapping action row. Each link stays intact instead of splitting its words across the registration button's line boundary. The longer French registration button can grow vertically on narrow phones. The existing landing browser journey verifies English/French at 320, 360, 390, 768, 1024 and 1280 pixels: the workspace link has one text line and the page has no horizontal overflow. Its identity-navigation/accessibility checks, all 46 frontend tests, TypeScript, production build, formatting and Markdown checks pass locally. Manual case UX01 includes the homepage language/layout check; the guide still contains 332 distinct cases. No backend functionality changed.

The first follow-up CodeQL run encountered a base-branch Dependabot update split between setup and analysis versions. Both steps are now pinned together to verified v4.39.7, with future CodeQL action updates grouped into one Dependabot PR. This preserves both security analyses.

## 21 December 2026 email readiness checkpoint

Optional Mailpit capture now provides a loopback-only development inbox and a separate isolated regression inbox, with no external relay configured. The API has explicit SMTP settings, bounded connection/read/write timeouts and production authentication/STARTTLS checks. A guarded Keycloak helper updates only SMTP and an explicitly requested verification policy, supports private password files, preserves Google settings and refuses implicit replacement of a different configured sender. Existing development verification policy remains unchanged; current Keycloak's recommended email-first registration is tested when verification is required.

Application delivery monitoring is platform-administrator only, with masked recipients, queue counts, status filtering, paging, safe failure categories and controlled audited retry of recent exhausted notification alerts. SMTP acceptance is distinguished from inbox delivery and from in-app read state. Ineligible/expired/accepted alerts and the two in-app-only attention kinds cannot be requeued. Concurrent/stale retries produce one accepted reset and audit. Invitation outcomes are persisted after commit, owners see failure/renewal guidance, and revoked/expired invitations are skipped. Raw invitation tokens are not retained for automatic resending; provider errors, reset links and SMTP secrets are not exposed by the monitor.

Final local regression passed **218 backend tests**, **46 frontend tests**, **11 Python setup safeguards** and **all 11 real-service browser journeys**. The new SMTP journey covers French email-first registration, password setup/recovery, rejection of old credentials, consumed/expired reset actions, English teammate verification and invitation acceptance, a real SMTP rejection followed by automatic recovery, an operator-seeded exhausted alert and audited administrator retry, and French phone/keyboard accessibility. With SMTP enabled, Google linking also exercises email proof and password fallback, completing any additional required verification rather than altering the authentication flow. Early browser failures exposed upstream email-first behavior, stale label/submit assertions, refresh timing and an inaccessible table scroller; the successful full run includes their corrections.

The four-worker synthetic workload completed **32 orders in 2.968 seconds**. Recovery passed in **2 seconds** with **36 successful migrations**, matching checked financial/account aggregates, notification attempt/acceptance counts, invitation outcomes, retry audits and retained encrypted-document/photo checksums. Background API delivery is stopped before the workload/restore comparison to keep this rehearsal deterministic. Formatting, Markdown, shell syntax and whitespace checks passed. Exact-head remote results are recorded on the separate email-readiness PR; the preceding pilot PR was already merged.

The manual guide adds **EM01–EM20** and now contains **372 distinct cases**. Earlier totals omitted 20 existing TM cases whose IDs included descriptive labels; those labels are normalized and counted correctly. README, email setup, API, schema and Google interoperability instructions are updated. The development inbox runs at localhost:8025, Keycloak uses local capture and the development API is healthy with capture enabled; Google, verification, storage and other existing settings were preserved. Environment exports in the guide are needed to keep optional API capture enabled after a manual restart.

This establishes local SMTP acceptance and functional account flows, not real recipient inbox delivery. Production sender/domain/DNS/TLS/provider acceptance, live Meta delivery, owner manual acceptance and the existing privacy/production recovery gates remain pending. No real IDs or external recipient messages were used in regression. Concurrent customer, tracking and invitation-storage edits remain outside the email checkpoint. Back-in-stock alerts remain the next product feature.

## 22 December 2026 slow-network recovery

[Issue #55](https://github.com/Awambeng/kamerbiz/issues/55) adds a shared frontend request deadline: 30 seconds for ordinary requests and 120 seconds for multipart uploads. The deadline covers authentication lookup and response-body consumption. Caller cancellation remains effective, and late token refresh cannot dispatch a request after its deadline. Authenticated API requests and public storefront, checkout, tracking, history, referral and verification requests use the helper. It does not automatically replay writes.

Shared feedback distinguishes timeout, connection failure and HTTP 401 in English and French. Checkout keeps its reservation token when retrying unchanged details on the same page and retains payment-status reconciliation after uncertain receipt submission. Tracking waits for a refresh to settle before scheduling the next poll, ignores superseded results and preserves visible order details when a refresh fails. A manual refresh action restores tracking without discarding the form.

Validation passed 55 frontend tests, TypeScript and the production build. Three Chrome journeys with synthetic API fixtures cover reservation timeout/retry token preservation, payment-status reconciliation without repeated submission, slow tracking polling and recovery while retaining order details. The checkout browser fixture shortens native deadlines to 500 milliseconds; transport tests separately verify the 30/120-second policy, stalled response bodies, cancellation and delayed authentication. These checks do not constitute real-device/slow-network testing or owner acceptance. Backend behavior, real inbox delivery and production infrastructure were not reverified by this frontend change. No merge or deployment was performed.

Manual cases UX11–UX14 describe the new recovery checks. Back-in-stock alerts are deferred while existing pilot journeys are tested and improved.

## 23 December 2026 — account and payment polish

Settings now uses the dedicated email action, reports identity-action completion/cancellation, and reads authenticated OTP credential metadata with an unavailable/retry state. Both realm imports preserve the standard required actions and grant the web client only the account view-profile scope needed for this read. A temporary fresh-realm import verified these actions, the narrow role scope and disabled full scope; it was deleted after the check.

Payout proof selection now previews images, rejects unsupported/empty/oversized files before submission and shows saving/loading feedback. Repeated proof retrieval is disabled while pending. Receipts show delivery and withdrawal charges on screen and provide a clickable tracking link in downloaded HTML. Recovery compares proof counts, byte lengths and per-record checksums. Local email instructions match default Mailpit startup; Markdown checks exclude generated browser reports.

Validation: **222 backend tests**, **55 frontend tests**, TypeScript and production build passed. All **17 browser journeys passed (3.7 minutes)**, including authenticator enrollment, unavailable-status recovery, dedicated email cancellation, profile updates, English/French Settings at 320/390/1280 pixels, invalid proof size, slow-network recovery and existing commerce/identity flows. The four-worker workload completed **32 orders in 2.915 seconds**. The isolated restore passed in **2 seconds** across **37 migrations**, including four payout proofs (272 bytes total) and their checksums. Identity configuration tests passed **11/11**. Formatting, Markdown, shell syntax and whitespace checks passed. Remote checks are tracked on [PR #56](https://github.com/Awambeng/kamerbiz/pull/56).

The guide adds UX20–UX31 and now contains **388 distinct case identifiers** (the quick-reference index repeats some identifiers). These are guided acceptance cases, not a claim that an owner has manually executed all of them. Physical iPhone Safari, real SMTP/Meta delivery, owner acceptance, privacy operations and intended-host deployment/recovery remain unverified release gates. The development API was restored and its readiness endpoint returned UP; isolated test services use separate ports and volumes.

The final focused rerun passed both the commerce/payout and Settings journeys (1.0 minute), including French commission-table and expanded payout-form mobile checks. It verified the localized payout grid width fix, real authenticator enrollment/status recovery and captured layouts. These checks supplement the complete 17-journey run above.

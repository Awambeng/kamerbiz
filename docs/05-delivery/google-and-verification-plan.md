# Google authentication and owner/shop verification

## Delivery order

1. Configure Keycloak Google brokering with explicit existing-account confirmation, branded login/signup actions, operator setup and local broker regression.
2. Implement owner-scoped encrypted evidence submission, administrator review/revocation, audit history, retention cleanup and public verification status.
3. Add simple bilingual owner and administrator screens and public badges. Permit preparing a shop before verification; configure verified-shop eligibility when rolling out the agent marketplace requirement.
4. Add guided manual cases, provider/permissions/privacy/retention regressions, run the complete suite and inspect final-commit CI.

## Scope and controls

Google authentication does not verify a shop or owner, grant platform roles or bypass separate business/agent onboarding. Keycloak remains the token issuer. Matching emails never silently link accounts. Google secrets belong only to Keycloak.

Verification is per shop and submitted by its owner. Collect legal name and three image documents: ID front, ID back and evidence connecting the owner to the shop. Accept JPEG/PNG/WebP only, at most 5 MB and 16 million pixels each. Re-encode images without metadata; encrypt saved bytes with AES-256-GCM and an operator-supplied key. No ID number, date of birth, original filename or arbitrary document URL is stored separately. Documents are available through authorized API responses only, never public image URLs. Database backup contains encrypted evidence and requires the separate encryption key for recovery.

Statuses: not submitted, pending review, changes requested, verified and revoked. Reviewers must hold a dedicated verifier grant as well as platform administrator access. They cannot approve their own shops. Review decisions, document access, owner resubmissions and automatic deletion have an audit trail without document contents. Current shop identity changes invalidate verification. Status and review notes are owner-only; the public badge states what was checked and does not guarantee products, payments or delivery.

Modes are disabled, test and live. Disabled accepts no submissions. Test requires fictional-document confirmation. Live also requires an operator-approved notice version. Live support is authorized; regression uses fictional documents exclusively. Default post-review evidence retention is 30 days, with abandoned pending evidence deleted after 30 days as well; deleting evidence preserves decisions and audit records. Database backup retention and legal/privacy review remain operator release gates.

## Implemented and tested

The broker setup, themed signup action, private encrypted evidence workflow, independent reviewer permissions, retention snapshots, current-document review requirement, withdrawal, public badge and optional promotion gate are implemented. Local validation passes 181 backend tests, 46 frontend tests, four Python safeguards and ten browser journeys, plus the commerce workload and populated database recovery. GV01–GV28 extend the manual guide. See the [recorded checkpoint and remaining live/operator gates](pilot-readiness.md#18-december-2026-google-and-owner-verification-checkpoint). Final-commit CI is checked separately on PR #36.

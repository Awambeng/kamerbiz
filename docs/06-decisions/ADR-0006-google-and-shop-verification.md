# ADR 0006: Google brokering and private owner/shop verification

- **Status:** Accepted for implementation; live operator acceptance pending
- **Date:** 2026-12-18
- **Decision owners:** KamerBiz project
- **Related work:** #26, PR #36

## Decision

Add Google through the existing Keycloak broker, preserving issuer/subject identities and business authorization. Explicit account-link confirmation and proof of the existing identity are required; matching email alone never merges accounts. Keep separate business/agent onboarding and normal email/password access. Google authentication does not verify shop ownership or grant reviewer rights.

Verify owner identity and their connection to each shop through owner-submitted legal name, ID card front/back and shop evidence, manually reviewed by a separately authorized administrator. Real collection support is authorized. Ship disabled by default with explicit TEST/LIVE configuration, encryption key, notice version and live privacy contact. Use fictional data in regression.

Store validated, metadata-free, bounded image evidence as AES-256-GCM ciphertext in PostgreSQL. This makes evidence replacement and deletion atomic with application state and backup inclusion explicit. Reviewer document access and decisions are audited. Public responses expose only the badge outcome and meaning; test approvals have no public badge. Identity-detail changes invalidate review. Owners can withdraw and delete evidence. Scheduled retention removes expired documents while preserving decision history.

Verified-shop eligibility for the agent marketplace is an explicit staged-rollout configuration. Enable it with live review operations; it gates offers, curated collections and new referral visits without rewriting earlier financial attribution. Direct commerce and preparation remain available.

## Consequences and limits

Operators must secure and recover the separate encryption key, restrict reviewer grants, review applicable privacy requirements and notice, configure TLS/encrypted host storage, and expire backups. A document review is not government validation, biometric/liveness assurance or a guarantee of delivery. Stronger identity assurance can be added through a specialist provider later. Automatic verification, OCR, ID-number matching, face recognition and mixed-key rotation are not included.

[Setup, policy and retention](../05-delivery/google-and-verification-setup.md) · [Original identity decision](ADR-0003-identity-provider.md)

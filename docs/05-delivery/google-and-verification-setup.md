# Google sign-in and private shop verification setup

## Google sign-in

KamerBiz uses Keycloak's Google broker. Google authenticates the person; KamerBiz still controls business/agent onboarding, shop membership, reviewer access and suspension. There is one Google action for both login and first signup. The selected business or agent entry path is preserved. Existing email/password accounts continue working.

1. In Google Cloud create a Web application OAuth client and configure its consent screen for the intended users. Use separate development and production clients. Follow [Keycloak's Google setup](https://www.keycloak.org/docs/latest/server_admin/index.html#_google) and [Google's button guidelines](https://developers.google.com/identity/branding-guidelines).
2. Register exactly `https://YOUR-IDENTITY-HOST/realms/kamerbiz/broker/google/endpoint` as the production redirect URI. Locally use `http://localhost:8081/realms/kamerbiz/broker/google/endpoint`. This is the identity server callback, not the React application URL.
3. Keep the client secret in a restricted secret file outside the checkout (for example `/run/secrets/google-client-secret`, containing only the secret). Set `KEYCLOAK_ADMIN_URL`, `KEYCLOAK_ADMIN`, `KEYCLOAK_ADMIN_PASSWORD`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET_FILE` through your secret manager or protected process environment. Never paste secrets into chat, shell history, Git or a `VITE_*` variable.
4. Run `python3 infra/keycloak/configure-google.py`. It updates or creates only the Google provider and refuses missing account-link confirmation or password reauthentication, disabled parent flows and known automatic linking authenticators. Do not replace the standard First Broker Login flow with automatic email matching.
5. Verify the enabled Google provider in Keycloak. The realm template imports it disabled; restarting an existing imported realm does not apply JSON changes automatically. Provider configuration does not require restarting the API or frontend. Disable the provider in Keycloak to hide the action again.
6. Test both login and registration, new business and agent accounts, cancellation, an existing matching email, incorrect linking credentials, linked-account return login, language and phone layout. Matching email must request explicit linking and proof of the existing account. The existing issuer/subject and shop access must remain unchanged.

The custom registration template adds the same provider choices as login while retaining the Keycloak 26.8.2 validation/terms/password controls. Review it when upgrading Keycloak. The Google button uses a soft neutral fill in light mode and charcoal fill in dark mode, with the standard multicoloured mark and matching form spacing. Email trust is disabled in the provider; production verified-email and invitation flows still require the configured Keycloak email policy and SMTP. Google access/refresh tokens are not stored by KamerBiz.

The local browser fixture uses a synthetic OIDC provider behind the Google alias to exercise broker signup, cancellation and account linking. It never contacts Google and never verifies real Google credentials or Google's production app configuration. `infra/test/google-fixture.sh` is restricted to the isolated compose stack; never run or deploy the fixture in production.

## Owner identity and connection to a shop

Verification is one application per shop, submitted by an active owner. Managers, staff, agents and unrelated owners have no access. The application collects the owner's legal name, ID card front/back and one image establishing the owner's connection to the shop. A lease, owner authorization or suitable business document can support an informal shop; formal registration is not the only possible evidence. The shop phone, address and city must be saved first.

The owner accepts the displayed notice version. Only the owner and designated reviewers can view images; every successful view is logged. Reviewers need **both** `PLATFORM_ADMIN` and `IDENTITY_REVIEWER` persisted platform roles. Being a normal administrator is insufficient. A reviewer associated with the shop cannot approve, return or revoke its application.

Reviewers must open all three documents for the current application revision before approval. They check readable, apparently valid identity evidence, the legal name and the evidence connecting the owner to the shop. Request corrections for unreadable, expired, mismatched or insufficient evidence; include a useful reason without copying ID numbers into notes. Approval records a manual document review. It does not perform government-database authentication, biometric/liveness checks or establish a guarantee against forged/stolen documents. Use a specialist identity provider later if stronger assurance is needed.

Owners see pending review, changes needed, verified or withdrawn states, review reasons, evidence expiry and history. After corrections or revocation, they can submit a complete replacement. Pending submissions cannot be overwritten. Review decisions and owner writes use revisions and shop-scoped locks. Updating the shop name, phone, address, city, region or country invalidates pending/verified status and requires a fresh submission. Changing a description, logo, product or delivery fee does not invalidate identity review.

A public badge appears only for an approved **live** submission whose submitting owner remains active and an owner of that shop. Its explanation says KamerBiz reviewed identity and the connection to the shop; it does not guarantee goods, payments or delivery. Test approvals never receive a public trust badge. No document, legal name, rejection reason or private account ID is returned by the public badge endpoint.

## Configure verification

| Variable                                          | Meaning                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `APP_VERIFICATION_MODE`                           | `DISABLED` (default), `TEST` or `LIVE`. Disabled accepts no new submissions. Test requires fictional-document confirmation.          |
| `APP_VERIFICATION_ENCRYPTION_KEY`                 | Base64-encoded 32 random bytes, supplied from a secret manager. Required for TEST/LIVE and for reading retained encrypted documents. |
| `APP_VERIFICATION_NOTICE_VERSION`                 | Approved notice version, at most 80 characters. Required for TEST/LIVE.                                                              |
| `APP_VERIFICATION_PRIVACY_CONTACT`                | Published privacy contact email. Required for LIVE.                                                                                  |
| `APP_VERIFICATION_RETENTION_DAYS`                 | 1–90, default 30. Evidence expires this many days after submission while pending, and this many days after a review decision.        |
| `APP_VERIFICATION_REQUIRE_APPROVED_FOR_PROMOTION` | Default false for staged rollout. Set true when enforcing live verification for the agent marketplace.                               |

Generate an independent production key with `openssl rand -base64 32` in a secure operator session and store it immediately in the secret manager. Do not reuse the public synthetic test key. Keep a recoverable copy separate from database backups. Do not replace the key while encrypted evidence or retained backups still need it; rotating keys with mixed historical versions is not currently implemented. A missing/wrong key never returns plaintext and requires operator recovery.

To grant reviewer access, an authorized operator identifies the intended local user UUID and inserts `IDENTITY_REVIEWER` into `user_platform_role` for that user, alongside its existing `PLATFORM_ADMIN` role. Use a parameterized database administration operation. Do not infer reviewer rights from an email address or a browser role. Remove the dedicated grant to revoke document/review access. The isolated test bootstrap grants both roles only to the synthetic test administrator.

Prepare the shop and products first. With marketplace enforcement true, only eligible products from live-verified shops appear in agent offers, curated public collections or new referral visits. Disabling/revoking verification prevents new clicks. Existing eligible attribution snapshots and financial records retain their original rules. Direct shop commerce and owner setup remain available. Review existing shops before enabling enforcement; TEST approvals cannot satisfy the live requirement.

## Evidence storage, deletion and recovery

The API accepts JPEG/PNG/WebP images up to 5 MB and 16 million decoded pixels each. It validates file contents, bounds output to 2,000 pixels and re-encodes a PNG without source metadata. PDFs and arbitrary document URLs are unsupported. Original filenames, ID numbers and birth dates are not saved as separate fields.

Saved document bytes use AES-256-GCM with a fresh nonce and shop/document-kind authenticated context. They live in bounded private PostgreSQL records, atomically with their submission. They do not use the public product-image bucket or presigned public URLs. Protected responses are PNG with no-store headers and are retrieved as temporary browser blobs; object URLs are revoked on closure. Browser UI cannot prevent a permitted reviewer from photographing or saving a displayed document, so reviewer assignment and operating procedures remain important.

Access stops at `delete_after` even before cleanup. The hourly cleanup removes expired encrypted bytes and the saved legal name, records deletion and preserves the decision/audit trail. Pending evidence that expires becomes Changes needed. A review decision resets retention from its decision date using the submission’s snapshotted period; later configuration changes cannot extend that accepted period. An owner can withdraw immediately, removing documents and the public badge and clearing the saved legal name. Account deletion requests are included in cleanup and revoke verification. Resubmission replaces the current encrypted files atomically; old decisions remain audited without file contents.

Deletion from the active database does not instantly erase historical backups, replicas, WAL or temporary request files. Define and enforce backup expiry, encrypted disks/temp volumes, access controls and restore-time cleanup before collecting real IDs. After a restore, run the cleanup before reopening document access. Backup/restore regression checks populated verification records and exact encrypted-document checksums; the separate production key recovery and host controls need a production rehearsal.

Before enabling LIVE, review the notice and retention schedule against applicable privacy requirements, publish the actual contact, establish reviewer ownership and incident handling, configure TLS and encrypted storage/backups, and confirm recovery/deletion procedures. This implementation is not a claim of legal compliance. Live Google acceptance, real ID review operations and production privacy controls remain unverified until the operator performs them. Development and automated tests use fictional evidence exclusively.

See [guided cases](manual-pilot-testing.md#google-authentication-and-owner-verification).

With SMTP configured, Keycloak may prefer email proof when linking an existing identity. The user still confirms the link and proves access to the existing account, either through its email action or **Try Another Way → Password**. Matching the broker email alone does not grant access. The isolated regression covers both paths; the helper keeps confirmation and password reauthentication configured and does not enable automatic account linking.

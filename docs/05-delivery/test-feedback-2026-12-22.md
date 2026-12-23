# Test feedback follow-up — 22 December 2026

## Changes

| Feedback                                                         | Result                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CLS 0.13; blank area below mobile footer                         | Preload the two main fonts, keep the initial loading surface outside document flow, use the small viewport height, and clip the rotated hero without creating a scroll container. Safe-area padding belongs inside the footer. Chromium at 390 × 844 measured CLS 0.029 and no space after the footer; physical iPhone Safari still needs a retest.                                                                        |
| Google configured but disabled                                   | Enable the existing local provider while preserving its credentials. New local realm imports enable Google automatically when server-side client ID and secret are supplied. Missing credentials leave it disabled.                                                                                                                                                                                                        |
| Account link exposes the identity console; settings hard to find | Visible Settings page for account status, security actions, notification preferences, and deletion. Shop tools remain in the sidebar. Password/profile/email/MFA changes use secure identity forms and return to Settings.                                                                                                                                                                                                 |
| Google callback reset                                            | The supplied stack trace is a reset of an outbound identity-provider connection. A successful second attempt is consistent with an intermittent transport failure; it does not prove a registration-code defect. No TLS bypasses or automatic replay of single-use OAuth codes. Investigate container DNS, proxy and outbound HTTPS if this repeats.                                                                       |
| Full-scope warning                                               | Disable full scope in both realm definitions and the existing local web client. API audience mapping remains explicit; application permissions come from database memberships.                                                                                                                                                                                                                                             |
| Agent code hard to remember                                      | Name plus six digits, for example `GRACE-482193`, with uniqueness enforced by the database and collision retries. Migration also gives existing agents readable codes; historical codes remain accepted aliases for shop sales. Updating payout contact details does not change the code.                                                                                                                                  |
| Storefront logo cannot be opened                                 | Accessible image dialog for both shop logos and agent storefront images.                                                                                                                                                                                                                                                                                                                                                   |
| Referral creation looks like a reload                            | Retain the offers while the resource refreshes; make the action explicitly a non-submit button. Browser scenario also checks that the document stays the same.                                                                                                                                                                                                                                                             |
| Email unverified after registration                              | Require verification in both realm imports and apply it to the existing local realm. Preserve configured SMTP; use Mailpit when local SMTP is absent.                                                                                                                                                                                                                                                                      |
| Guest sees seller WhatsApp sharing UI                            | Customer receipt view with items, prices, date, reference, total and retention guidance. Download a standalone HTML receipt that can be printed or saved as PDF. Seller-side sharing remains available to sellers.                                                                                                                                                                                                         |
| Customer withdrawal charges                                      | Owner-configured fixed FCFA charge per payment method; disclose before checkout, calculate on the server, include in the expected-total check, and snapshot on the order. Default zero; owners must enter their applicable charge. Operator transfer fees charged separately by the network are not deducted from the order total.                                                                                         |
| Pay agent and attach proof                                       | Pay agent opens the recipient and exact amount, with MTN `*126#` or Orange `#150#` dial link. Record the completed external transfer with optional JPEG/PNG/WebP proof up to 2 MB. Private proof access for the paying owner and receiving agent, immutable after upload. Upload can be retried from payout history. Existing agent confirmation/dispute history is retained. Operator charges must not reduce commission. |

## Local setup

Google’s existing secret is masked by the admin API and remains in Keycloak; it was not copied or exposed. The ignored `.env` and `.env.example` now include configuration keys for provisioning credentials in new environments.

The existing local realm was updated using `infra/keycloak/apply-feedback.py`. This preserves users, SMTP and Google credentials. Mailpit is available at <http://localhost:8025> for local verification messages; this is a development mail catcher, not delivery to an external inbox.

For a fresh local installation, `docker compose up -d` starts mail capture. Put real Google credentials only in the ignored `.env` (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`), or use `GOOGLE_CLIENT_SECRET_FILE` with `configure-google.py`. Never put them in `VITE_*`, committed JSON, logs or frontend code. Register the exact Keycloak broker callback in Google Cloud. Existing realms are not overwritten by startup imports; use the configuration scripts to update them.

The local API was restarted with its existing configuration and applied migration V819. Other installations must restart their API to apply it. In the sidebar, open Payments → Payment methods and set each method's withdrawal charge. Until an owner configures it, the charge is zero. Commission payouts never deduct that charge.

## Validation

- 223 backend tests passed across the suite and focused reruns, including populated-schema upgrades, stable agent codes, fee calculations and private evidence access.
- 55 frontend tests and the production build passed; 11 identity configuration tests passed.
- Browser scenarios passed for mobile layout/CLS, logo and receipt download, checkout recovery, slow/failed tracking refreshes, French identity navigation, verified signup/password recovery/email failure, Google brokering/account linking, and the vendor/agent/customer sale through payout proof, receipt confirmation, refund and dispute.
- Chromium mobile viewport: CLS 0.02888; no document area after the landing footer. This does not replace a physical iPhone Safari test.

## References

- [Keycloak application initiated actions and email verification](https://www.keycloak.org/docs/latest/server_admin/): identity-sensitive changes remain with the identity provider while KamerBiz owns the settings navigation.
- [Shopify Collabs personalized affiliate links](https://help.shopify.com/en/manual/promoting-marketing/collabs/merchants/custom-storefronts): readable names are an established affiliate-sharing pattern; KamerBiz adds digits for uniqueness.
- [Keycloak outgoing HTTP configuration](https://www.keycloak.org/server/outgoinghttp): connection pools, proxy settings and timeouts for repeated provider transport failures.
- [Orange Cameroon tariffs](https://www.orange.cm/fr/tarification-orange-money-update.html): tariffs depend on the operation; no universal withdrawal percentage is embedded in checkout.

## Settings layout follow-up

Settings now separates account details, security, notification preferences and account deletion. Shop navigation remains in the sidebar. Actions use aligned rows on desktop and stack on phones. Account actions continue through the themed identity forms and return to Settings. The two-factor row offers setup without claiming that an authenticator is already enabled; authenticator status is read from Keycloak’s authenticated account credential metadata, with unavailable/retry feedback.

To check this change:

1. Open Settings as an owner and as an agent. Confirm it contains account, security, reminder preferences and deletion only. Shop tools and agent payout details remain accessible through their existing workspace navigation.
2. Repeat in English and French at phone and desktop widths. Check long names and email addresses wrap without horizontal scrolling; tab through every action.
3. Open Edit profile, Change email, Change password and Set up two-factor authentication. Complete or cancel each secure flow and confirm return to Settings. Email uses the dedicated UPDATE_EMAIL action; successful changes must follow the realm’s verification policy.
4. With an unverified test account, check that Verify email appears. A verified account should show its verified status instead.
5. Change a notification preference and refresh to confirm it persists. Cancel account deletion and confirm the account remains accessible. Use a disposable account to test submitting deletion.

Password, email verification and authenticator enrollment remain identity-provider flows. Replacing them with embedded client forms requires a separate supported identity integration, reauthentication and credential lifecycle work; it is not part of this layout change.

## Production polish follow-up

- Email changes use UPDATE_EMAIL, enabled in both imports and the existing-realm helper. Settings displays Keycloak action completion/cancellation feedback and reads only the current user’s OTP credential metadata. The web client receives the narrow account view-profile scope; no administrator credentials or credential mutation API is added.
- Payout screenshots have previews and validation before submission. Saving/loading controls prevent repeated interaction; failures allow retry. Progress is an indeterminate uploading/saving state, not a fabricated percentage.
- Customer receipts show delivery and withdrawal charges; downloaded HTML includes a clickable tracking link.
- Recovery compares payout proof count, byte length and per-record checksum. Mailpit instructions match default development startup.
- UX20–UX31 cover the follow-up. Physical Safari, external provider delivery, intended-host recovery and owner acceptance remain pending.

Existing installations must run the updated `infra/keycloak/apply-feedback.py` with their private administrator environment to enable UPDATE_EMAIL and account view-profile scope for the web client. Users must sign in again to receive the updated role scope. The helper preserves existing Google credentials and SMTP settings.

Latest combined regression (23 December): 222 backend tests, 55 frontend tests, 11 identity configuration checks and all 17 browser journeys passed. Workload: 32 orders/four workers in 2.915 seconds. Recovery: verified in 2 seconds, 37 migrations, including four private payout proof checksums. The prepared manual guide contains 388 distinct case identifiers; manual owner acceptance remains pending.

Two additional focused browser journeys passed after adding French commission-table and mobile payout-form checks. The expanded payout form exposed a grid minimum-width issue; a constrained single-column grid fixed it. Captured French Settings (320 pixels), French commissions (390 pixels) and the payout form were visually reviewed. Keyboard/accessibility and overflow checks passed. This is Chromium viewport coverage, not a physical Safari test.

## PR security review follow-up

The CodeQL analysis jobs completed successfully, but the separate pull-request CodeQL security gate reported two high-severity `js/xss-through-dom` findings at the uploaded-file previews. Earlier reporting checked the workflow jobs and missed that gate. Release checks must include the complete pull-request check rollup and security findings, not only successful analysis execution.

Both preview paths now use a shared canvas component that draws decoded raster pixels. Uploaded files never become preview document URLs. Size/type/signature checks reject disguised markup, and browser decoding rejects corrupt images. Saving waits for successful decoding; stale decode completions are ignored after replacement/unmount, and bitmap resources are closed. Server-side image validation and private proof access remain in force. UX27 includes mislabeled image files in both forms.

Local validation for this security fix: all 58 frontend tests, TypeScript and production build passed. Both affected browser journeys passed (1.2 minutes), covering initial payout proof and history attachment, disguised HTML/SVG, corrupt image data, oversized files, valid replacement/preview, private agent viewing and receipt confirmation/retry. A corrupt legacy PNG fixture was replaced with a valid browser-generated PNG; decoding was not weakened. Formatting, Markdown and whitespace checks passed. The separate security gate and all review findings must be checked on the resulting commit before reporting CI green.

## Landing page and Settings navigation

Settings contains account details, secure account actions, reminder preferences and account deletion. Duplicate shop/team/payment/commission/WhatsApp links and the agent payout shortcut were removed; the existing workspace navigation remains the place for those tools.

The public homepage now explains available features, three setup steps, business team access, payment/guest-order/price-control FAQs and account creation. The agent landing page has its own offers/referral/storefront/earnings content and onboarding steps. Content is available in English and French; it describes external payment verification accurately and makes no automatic-transfer, guaranteed-income, pricing or testimonial claims. Desktop section links and keyboard-operable FAQs help users find details.

Validation for the landing/Settings update: all 58 frontend tests, TypeScript and production build passed. Five browser journeys passed (1.2 minutes), covering both public account types and languages, 320/390/768/1280-pixel layouts, FAQ keyboard use, dark mode, agent registration routing, the complete vendor/agent/customer sale, and secure account actions. The existing landing journey also checks 360 and 1024 pixels. Mobile landing CLS remained 0.02888. French mobile screenshots were visually reviewed. Formatting, Markdown and whitespace checks passed. UX32–UX33 bring the guided manual document to 390 distinct identifiers; physical-device and owner acceptance remain pending.

## Final cleanup pass

Settings now offers an inline retry when account details fail to load; unavailable account actions remain disabled until recovery succeeds. The browser case simulates an account API failure and retries without a full-page reload. The landing header’s redundant language conditional was removed. The readiness guide now identifies the current validated baseline separately from dated historical results. Technical API/schema documents now describe V819 withdrawal-charge snapshots, readable/legacy agent codes and immutable private payout evidence, including safe previews and server validation.

Cleanup validation: 58 frontend tests, TypeScript/build and both focused browser journeys passed, including account API failure/retry, secure account actions and both public landing variants. UX34 covers account-detail recovery; the guide now has 391 distinct case identifiers. Formatting, Markdown and whitespace checks passed. Complete PR checks will be recorded against the resulting revision.

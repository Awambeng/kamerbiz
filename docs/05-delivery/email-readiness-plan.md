# Email readiness

1. Provide a loopback-only Mailpit inbox for development and a separate isolated regression instance. Capture messages locally; configure no external relay. Do not overwrite existing Google or production SMTP settings.
2. Exercise Keycloak registration verification, recovery, invitation delivery and application notifications through real SMTP. Use fictional addresses, test English/French messages, expired/reused links, old-password rejection and simulated SMTP failure/recovery. Existing browser journeys keep their normal account policy; the email-specific journey restores its temporary realm settings.
3. Add administrator-only application delivery monitoring: masked recipients, queued/retrying/failed/accepted states, safe error categories and controlled audited retry of recent failed notification alerts. Keep ID evidence, financial details, reset/invitation links, SMTP credentials and raw provider errors out of this view. Keycloak delivery remains managed in its own console. Invitations report success/failure but require renewal rather than retention of their raw token for automatic retries.
4. Document separate Keycloak/API SMTP setup, local capture and production TLS/authentication requirements; extend guided cases. Run full regression, synthetic workload/recovery and exact-head CI. Local SMTP acceptance does not prove real inbox delivery or production DNS/provider configuration.

Back-in-stock customer alerts build on this email setup; see the [alert scope and delivery policy](back-in-stock-plan.md).

## Validation record

Email readiness is implemented. See the [checkpoint](pilot-readiness.md#21-december-2026-email-readiness-checkpoint) for measured regression results and remaining production gates, and the [setup guide](email-setup.md) for the local inbox, separate sender configuration and delivery monitor. EM01–EM20 describe manual acceptance; prepared cases are not automatically marked as a completed owner session.

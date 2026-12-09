# Open questions

These questions need answers before the related behaviour is implemented. They do not change accepted product decisions recorded in `decision-log.md`.

## Agent attribution

- Should account-based attribution be introduced later for customers who sign in, and what consent and privacy rules would apply?
- How should self-referrals and suspicious repeat orders be detected without blocking legitimate customers?

Pilot attribution scope, terms after a pause, commission basis, rounding, refunds and settlement rules were approved on 8 December 2026. [ADR 0005](ADR-0005-agent-attribution-and-settlement.md)

## Vendor and agent operations

- Which fields and conditions must a vendor provide before a product can be promoted?
- Can vendors pause an individual agent for abuse without introducing an approval gate for everyone?
- What dispute process should exist for missing or incorrect commission records?
- What additional evidence should vendors retain for reconciliation of disputed external transfers?

## Customer and checkout experience

- How should a cart containing products from several vendors be presented? **Accepted first-release rule: separate vendor-specific checkouts and orders.**
- Which customer contact fields are mandatory for guest checkout in each fulfilment scenario?
- What is the order cancellation policy after payment has been confirmed?

## Platform operations

- What moderation actions are available for spam, fraud or deceptive promotion?
- What account recovery and contact channels are required?
- What retention period applies to referral, order and commission audit records?
- What privacy notice and consent are needed for browser-based referral attribution?

## Business model

- Would vendors pay a subscription, a commission-related fee or another model?
- Should agent network access be included in the base plan or offered as a paid capability?

## Technology and operations

- Where should the platform be hosted?
- What will hosting and file storage cost?
- What backup, monitoring and support process is needed?
- What data should be kept, and for how long?

## How to close a question

Record the answer, evidence, date and decision in the decision log when the team agrees.

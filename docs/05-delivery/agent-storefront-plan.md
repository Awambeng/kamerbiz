# Personal agent storefronts

## Scope

An enrolled agent creates one storefront with a name, stable unique link, short introduction and optional uploaded photo. It starts as a draft. The agent selects and orders up to 100 eligible products from participating businesses, then publishes once at least one is available. Saved unavailable products remain visible to the agent for removal or reordering but are hidden publicly; they can become visible again when eligible. Unpublishing or suspending the agent hides the public page and photo.

The public page identifies the agent as an independent sales agent and shows the actual seller for each product. It exposes no commission rates, payout contacts or private customer information. Selecting a product follows the existing server-issued referral link and 30-day attribution rules, then opens that business's product and checkout. Browsing alone creates no referral attribution. Checkout, payments, delivery, refunds and commissions remain per business; there is no multi-business cart on the agent page.

Editing uses revision checks and serialized agent-scoped writes. Storefront links cannot be renamed after creation. Reordering or deleting products cannot modify historical orders or commissions. Selection changes reject duplicates, oversized lists and newly ineligible products. Public queries recheck promotion, stock, moderation, agent status and seller-owner availability. Individual referral visits also recheck eligibility.

Photo upload follows the existing JPEG/PNG/WebP validation and 5 MB input limit. The server bounds decoded dimensions, resizes to at most 512 pixels and re-encodes a PNG without source metadata. The saved photo belongs only to that agent. No arbitrary photo URL is accepted. Photo bytes are stored with the profile and included in database backup/restore. This bounded optional profile asset avoids orphaned uploads.

## Delivery

1. Add persistence and protected profile, selection, photo and visibility endpoints plus public listing/photo endpoints.
2. Add My storefront to the agent workspace and a public mobile-friendly page with seller labels, search and pagination.
3. Test ownership, stale edits, publication, collection ordering, unavailable/suspended items, image validation, privacy and real referral checkout attribution.
4. Update guides, run complete local regression, push signed commits and inspect CI for the final commit. Repair actual failures; do not bypass security checks to obtain green status.

## CI baseline

The existing pull request has a failing API-image scan for an embedded Go helper and CodeQL upload failures because code scanning was disabled while the repository was private. Image remediation is in scope. The user has since made the repository public. The next pushed commit must verify successful CodeQL uploads; no paid feature is enabled and no analysis is suppressed.

## Implemented checkpoint

Persistence, protected editing, photo handling, public collections and seller-specific referral navigation are implemented. Thirteen storefront database tests and the expanded browser commerce journey pass within the full 158-backend/44-frontend/eight-browser local regression. The 32-order workload and database restore, including exact photo checksums, pass. AS01–AS20 are prepared for owner acceptance. See [evidence and remaining gates](pilot-readiness.md#18-december-2026-personal-agent-storefront-checkpoint). Remote CI is verified separately on PR #36 after pushing the final commit.

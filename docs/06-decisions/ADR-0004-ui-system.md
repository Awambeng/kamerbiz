# ADR-0004: Use Tailwind CSS and shadcn/ui for the web UI

- **Status:** Accepted
- **Date:** 2026-12-01
- **Decision owners:** KamerBiz project
- **Related issue/PR:** UI system implementation

## Context

The first frontend release used hand-written CSS split across feature stylesheets. That worked for the initial screens but made it hard to keep the vendor workspace, storefront, tracking page and agent portal visually consistent. Contributors and AI agents repeatedly needed to invent spacing, colours and control styles. [ADR-0002](ADR-0002-application-stack.md) left the styling approach open and allowed Tailwind to be introduced with a dedicated change.

KamerBiz needs a small, documented UI system that:

- expresses the brand direction in code;
- makes consistent screens faster to build;
- remains accessible and mobile-first;
- can be understood and extended by AI agents;
- does not add a heavy runtime or a second design language.

## Decision

Use **Tailwind CSS v4** through the official Vite plugin for all styling, and adopt **shadcn/ui conventions** for component primitives. Primitives live in `apps/web/src/components/ui`, use Radix UI where behaviour is non-trivial (dialogs), and are themed with semantic CSS variables mapped to KamerBiz brand tokens.

Use `lucide-react` for icons and a locally bundled Inter variable font. Document the system in [the design system](../03-brand/design-system.md); that document is the source of truth for tokens, components, patterns, copy and accessibility.

Do not add a second component library or styling system.

## Alternatives considered

- **Continue with hand-written CSS** - no new dependencies, but duplicated patterns, inconsistent tokens and slower UI delivery. The existing stylesheet had already accumulated a second "refresh" block, showing the maintenance cost.
- **A full prebuilt SaaS template** - faster to look complete, but harder to adapt to KamerBiz's brand, bilingual copy, tenant rules and public storefront. It would also introduce code and patterns the team did not choose.
- **CSS Modules or styled-components** - scoped styling, but no shared token-driven component conventions and, for styled-components, additional runtime cost.
- **Tailwind without shadcn/ui** - workable, but every control would be rebuilt; shadcn/ui provides accessible, copy-owned primitives without a versioned runtime dependency.

## Consequences

### Positive

- One token layer drives colour, radius and state styling across every surface.
- Shared primitives reduce duplicated CSS and make screens faster to build consistently.
- Components are owned in the repository, so they can be adapted without fighting a library.
- The design-system document gives contributors and AI agents a concrete brief.
- Utility classes colocate styling with markup and shrink the shipped CSS.

### Negative / trade-offs

- The frontend now depends on Tailwind, Radix, CVA, `clsx`, `tailwind-merge`, `lucide-react` and a bundled font.
- Markup is more verbose, and reviewers must know Tailwind conventions.
- Existing feature stylesheets were removed, so this was a broad UI migration.
- shadcn/ui components are copy-owned and must be updated and reviewed manually.

## Security and privacy considerations

Styling must never enforce authorization. Hide or show controls for usability only; the backend remains the enforcement point. Do not place secrets, tokens or privileged data in class names, client-side state or bundle configuration. Payment evidence previews stay inside authenticated vendor screens and use short-lived object URLs. Keep third-party UI code limited to well-maintained packages and review dependency updates through the existing automation.

## Follow-up

- Keep the design system current when adding components or patterns.
- Add dark-mode tokens only when there is a product need.
- Revisit the component layer if the bundle grows materially or accessibility gaps are found.
- Replace the agent portal's sample data with real API-backed screens when the agent network backend is implemented.

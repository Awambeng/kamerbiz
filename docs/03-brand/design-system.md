# KamerBiz design system

**Status:** Implemented
**Applies to:** `apps/web`
**Read this before changing any UI.** It is the source of truth for the KamerBiz brand and interface. If a design need is not covered here, extend this document in the same change.

## 1. How to use this document with an AI agent

Give the agent this file plus the task. The agent must:

1. Reuse the tokens and primitives listed below instead of inventing colours, spacing or components.
2. Keep English and French copy in sync, and keep all user-facing strings in the screen's `words` object.
3. Preserve the trust rules of the product: payment evidence is private, a screenshot is not proof of payment, and vendor data is tenant-isolated.
4. Run `npm run typecheck`, `npm test` and `npm run build` in `apps/web` after changes.
5. Update this document when adding a component, token or page pattern.

### Agent brief (copy-paste)

> You are implementing UI in the KamerBiz web app (`apps/web`): React 19, TypeScript, Vite, Tailwind CSS v4 and shadcn/ui primitives. Read `docs/03-brand/design-system.md` first. Use the existing tokens (`bg-background`, `bg-card`, `text-primary`, `bg-accent`, `text-muted-foreground`, `border-border`), the components in `src/components/ui`, and the existing page patterns. Do not introduce a new colour palette, a second component library, or inline hex colours except brand-tinted artwork. Keep every string bilingual (`en`/`fr`), format money with `Intl.NumberFormat("fr-CM")` plus `" FCFA"`, and keep the vendor shell, storefront and agent portal visually distinct but from the same system. Verify with typecheck, tests and build.

## 2. Stack and file map

| Concern          | Choice                                                     |
| ---------------- | ---------------------------------------------------------- |
| Framework        | React 19 + TypeScript (strict), Vite 8                     |
| Styling          | Tailwind CSS v4 through `@tailwindcss/vite`                |
| Component system | shadcn/ui conventions, hand-maintained                     |
| Primitives       | Radix UI (`dialog`, `slot`), CVA, `clsx`, `tailwind-merge` |
| Icons            | `lucide-react`                                             |
| Type             | Inter Variable, bundled locally                            |
| Tests            | `node:test` + `react-dom/server` rendering tests           |

Key files:

- `apps/web/src/styles.css` — Tailwind import, brand tokens, dark tokens, elevation, base layer, motion.
- `apps/web/src/lib/theme.ts` — theme store (`useTheme`, `initTheme`, `toggleTheme`).
- `apps/web/src/components/theme-toggle.tsx` — accessible light/dark toggle.
- `apps/web/src/components/ui/` — primitives: `button`, `card`, `badge`, `input`, `textarea`, `label`, `dialog`, `table`, `empty-state`, `status-badge`.
- `apps/web/src/components/brand/logo.tsx` — logo mark and wordmark.
- `apps/web/src/lib/utils.ts` — `cn()` class merge and `formatMoney()`.
- `apps/web/src/App.tsx` — vendor workspace shell and routing.
- Feature screens: `catalog/`, `orders/`, `dashboard/`, `storefront/`, `agent/`.

## 3. Brand foundations

KamerBiz should feel **hopeful, helpful, modern and welcoming**: calm surfaces, strong forest-green structure, gold used for emphasis, coral only for small signals. Never use more than one accent per view.

### Colour tokens

Defined in `src/styles.css` and exposed as Tailwind utilities.

| Token                 | Value     | Utility examples             | Use                                      |
| --------------------- | --------- | ---------------------------- | ---------------------------------------- |
| `--brand-forest`      | `#173D32` | `bg-primary`, `text-primary` | Sidebar, primary buttons, headings       |
| `--brand-forest-deep` | `#102F28` | `bg-brand-forest-deep`       | Hover, overlays                          |
| `--brand-gold`        | `#E5B94F` | `bg-accent`, `text-accent`   | Active nav, highlights, commission       |
| `--brand-ivory`       | `#F7F5EF` | `bg-background`              | Page canvas                              |
| `--brand-coral`       | `#E4775C` | `bg-brand-coral`             | Small attention signals, never body text |
| `--success`           | `#2F6B4F` | `text-success`               | Verified, paid, completed                |
| `--warning`           | `#A9761F` | `text-warning`               | Pending, submitted, low stock            |
| `--destructive`       | `#B8513C` | `text-destructive`           | Rejected, failed, destructive actions    |
| `--muted-foreground`  | `#67776E` | `text-muted-foreground`      | Secondary text                           |
| `--border`            | `#E4E0D2` | `border-border`              | Dividers and outlines                    |

Semantic tokens (`background`, `foreground`, `card`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`) follow shadcn/ui naming so generated components work without translation.

**Never** hard-code a hex value in JSX unless it is artwork (gradients, chart bars, logo) or a reviewed one-off tint. Prefer semantic utilities.

### Dark mode

KamerBiz ships a dark theme built on the same semantic tokens. The `.dark` class on `<html>` swaps the token values; nothing else changes in component markup.

| Token                | Light     | Dark      |
| -------------------- | --------- | --------- |
| `--background`       | `#F7F5EF` | `#0C1815` |
| `--card`             | `#FFFEFA` | `#13231E` |
| `--foreground`       | `#1A3129` | `#E9F1EC` |
| `--primary`          | `#173D32` | `#86CBAA` |
| `--secondary`        | `#EFE9D8` | `#1C3028` |
| `--border`           | `#E4E0D2` | `#263B32` |
| `--muted-foreground` | `#67776E` | `#9DB1A7` |

Rules:

- Default to the system preference. `src/lib/theme.ts` persists an explicit choice in `kamerbiz-theme`; the inline script in `index.html` applies it before paint so there is no flash.
- Every shell repeats `ThemeToggle` beside its language control: workspace sidebar and mobile bar, landing header, storefront header, tracking header, agent sidebar and agent mobile bar. Labels come from the screen's `words` object (`themeToggle`).
- `--primary` is a light accent in dark mode, so text set on the fixed forest sidebar and hero panels uses `.on-forest`, which locally restores light `--primary-foreground`.
- Elevation utilities (`shadow-card`, `shadow-lifted`, `shadow-float`, `shadow-gold`) read `--elevation-*`, which dark mode retunes to black-tinted shadows.
- If a surface uses a hard-coded light gradient (hero artwork, chart tiles), add a `dark:` counterpart instead of changing the token. Use `dark:shadow-none` on white inset highlights.
- Gold tints use `text-gold-ink` and coral tints `text-coral-ink`; both have dark values. Never use raw `#7A5A10` for new work.
- Keep dark-mode artwork within the forest/gold palette; do not introduce a second dark accent.

### Typography

- Family: `"Inter Variable"` via `@fontsource-variable/inter`; utility `font-sans`.
- Page title: `text-2xl sm:text-3xl font-bold tracking-tight`.
- Section title: `text-base font-semibold`.
- Body: `text-sm leading-relaxed text-muted-foreground`.
- Meta: `text-[11px] text-muted-foreground`.
- Eyebrow: `eyebrow` utility (11px, bold, uppercase, `#8a6a20`). Use it instead of the raw classes.
- Money and metrics: `font-extrabold tracking-tight`; add `tabular-nums` wherever values stack or align.
- Inter is loaded with `cv02`–`cv04`, `cv11` and `ss01` enabled; headings use `tracking-[-0.03em]`.

Use `text-balance` for large headings and `line-clamp-*` for product copy.

### Shape, spacing and elevation

- Radius: cards `rounded-2xl`, controls `rounded-xl`, pills `rounded-full`.
- Page padding: `px-4 sm:px-6 lg:px-8` (public pages cap at `max-w-6xl`; workspace at `max-w-[1240px]`).
- Card padding: `p-5 sm:p-6`; dense list rows `px-5 py-4`.
- Vertical rhythm: `space-y-6` between page blocks, `gap-3`/`gap-4` inside grids.
- Elevation: `shadow-card` (default surface), `shadow-lifted` (hover on interactive cards), `shadow-float` (dialogs and the welcome preview), `shadow-gold` (gold CTAs).
- Shadows are warm and forest-tinted, never flat black; each token carries a 1px inset highlight so raised edges catch the light.
- Borders first, shadows second. KamerBiz should look calm, not floaty: no element is lifted off the page without a hover or dialog reason.
- Glass is reserved for sticky headers and the dialog overlay (`bg-background/75 backdrop-blur-xl saturate-150`). Content cards stay opaque.
- Gold hairlines (`.hairline-gold`) mark the top edge of dialogs, dark panels and hero surfaces; use at most one per surface.

### Motion

- Entrance animations: `animate-rise` (sections) and `animate-fade` (dialogs and overlays).
- `animate-pulse-soft` is only for live/status dots, never for large surfaces.
- Respect `prefers-reduced-motion`; the global stylesheet already disables motion.
- Hover transitions: 150–300ms, transform or colour only. Interactive cards use `card-interactive` (a 2px lift and `shadow-lifted`).

## 4. Component inventory

Components live in `src/components/ui` and are imported with the `@/` alias.

| Component                                                      | Use                                            | Notes                                                                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                       | Every action                                   | Variants: `default`, `gold`, `secondary`, `outline`, `ghost`, `destructive`, `link`. Sizes: `sm`, `default`, `lg`, `icon`. |
| `Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter` | Grouped content and panels                     | Use `Card` for any bordered surface outside the shell.                                                                     |
| `Badge`                                                        | Status, counts, labels                         | Tones: `default`, `gold`, `success`, `warning`, `destructive`, `muted`, `outline`.                                         |
| `StatusBadge`                                                  | Order, payment and fulfilment state            | Wraps `Badge` and maps status strings to tones.                                                                            |
| `Input`, `Textarea`, `Label`                                   | Form fields                                    | `Label` renders a stacked uppercase label; wrap the control.                                                               |
| `Dialog` + parts                                               | Create/edit forms, evidence, mobile navigation | Radix handles focus and escape. Use `showClose={false}` only when the content provides its own close control.              |
| `Table` + parts                                                | Dense tabular data (agent links, commissions)  | On mobile, prefer stacked cards over wide tables.                                                                          |
| `EmptyState`                                                   | Zero-data states                               | Provide `title`; add `description` and one action when useful.                                                             |
| `Logo`, `BrandMark`                                            | Brand lockup                                   | Use `inverted` on forest surfaces, `compact` in headers.                                                                   |

### Button rules

- One primary action per view. Secondary actions use `secondary`, `outline` or `ghost`.
- Destructive actions must use `destructive` or `text-destructive` on ghost; never gold.
- Loading text replaces the label (`Saving…`), and the button is disabled while busy.
- Icon buttons need `aria-label`.

### Form rules

- Every control has a visible `Label` or an `aria-label`.
- Validation messages use `role="alert"` and `text-destructive`.
- Keep forms short; group related fields in a `sm:grid-cols-2` grid.
- Disabled states must be visually obvious (`opacity-60`, `cursor-not-allowed`).

### Status rules

- Order, payment and fulfilment are separate concepts. Never collapse them into one badge.
- Verified/paid/completed use success. Submitted/preparing/pending use warning. Rejected/failed use destructive.
- The tone mapping lives in `src/components/ui/status-badge.tsx`; extend it there, not per screen.

## 5. Page patterns

### Vendor workspace (`App.tsx`)

- Fixed forest sidebar at `lg` and above: brand, business switcher, section nav, agent portal, store link, user and language.
- Below `lg`: sticky top bar with compact logo, store shortcut and menu dialog.
- Main column: breadcrumb row, feedback banners, then the active screen.
- Active nav uses gold fill with forest text. Never use gold for two nav items at once.
- Theme toggle sits with the language switch; the mobile bar repeats it so the theme is always one tap away.

### Screen header

```tsx
<header className="flex flex-wrap items-end justify-between gap-4">
  <div>
    <p className="eyebrow">KAMERBIZ AREA</p>
    <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
    <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{intro}</p>
  </div>
  {/* one primary action */}
</header>
```

### Metrics and lists

- Metric cards: icon tile, label, large `strong` value, one text action.
- Lists: `divide-y divide-border/70`, hover `bg-secondary/25`, no zebra striping.
- Loading: skeletons (`animate-pulse` on `bg-secondary/60`) plus an `sr-only` loading sentence.
- Errors: a single alert block with a retry action; never a toast-only error.
- Empty: `EmptyState` with an icon and one next step.

### Public storefront and tracking

- Warmer and more editorial than the workspace: large hero, rounded `[2rem]` surfaces, store initial as artwork, gold/ivory gradients.
- Same tokens, same buttons; do not import workspace chrome.
- Guest checkout must never show sign-in or account prompts.
- Payment evidence stays private; the customer only sees their own tracking token view.

### Agent portal (`src/agent/AgentPortalPage.tsx`)

- Preview only until the agent API exists. It uses sample data and must keep the visible preview banner.
- Visual language: discovery-first, commission terms always visible next to price, eligibility state explicit.
- Attribution and commission copy must stay honest: 30-day window, last referral wins, vendor pays outside KamerBiz.
- Do not invent backend calls or present sample data as real.

## 6. Content and localisation

- Every screen owns a `words = { en: {...}, fr: {...} } as const` object. Add both languages in the same change.
- English is the default; French must be a complete translation, not a partial fallback.
- Money: `new Intl.NumberFormat("fr-CM").format(value) + " FCFA"`.
- Dates: `Intl.DateTimeFormat` with `fr-CM`/`en-CM` or `fr-FR`/`en-GB` as already used per screen.
- Prefer plain words over technical terms. Say "payment evidence", not "blob"; "store address", not "slug".
- Never promise growth, automatic payment confirmation, or that a screenshot proves payment.

## 7. Accessibility

- Target WCAG 2.2 AA contrast. Forest on ivory, ivory on forest and dark text on gold pass; coral and muted gold are for signals, not body copy.
- Keep the global `:focus-visible` ring and per-control ring styles.
- Dialogs come from Radix; always include `DialogTitle` (use `sr-only` when the title is visual only).
- Icon-only controls need `aria-label`. Decorative icons use `aria-hidden="true"`.
- Do not remove labels in favour of placeholders.
- Touch targets: at least 40px high (buttons default to 44px).

## 8. Do and do not

### Do

- Build new screens from `Card`, `Button`, `Input` and the page patterns above.
- Keep one accent colour per screen.
- Use `text-muted-foreground` for supporting copy and reserve `text-foreground` for primary content.
- Prefer semantic HTML (`header`, `main`, `section`, `table`, `label`).
- Show honest loading, empty and error states.

### Do not

- Add a second UI library, CSS framework or icon set.
- Add gradients to text, glassmorphism everywhere, or decorative illustration that implies guaranteed growth.
- Use African imagery or patterns as decoration or stereotype.
- Hide tenant or permission rules in the frontend only.
- Use `!important`, inline styles for layout, or arbitrary hex colours for standard surfaces.

## 9. Adding a component or screen

1. Check whether an existing primitive or pattern already covers the need.
2. If it is a new shadcn/ui primitive, add it under `src/components/ui` using the installed CVA + Radix conventions and map it to semantic tokens.
3. If it is a product pattern, compose it from primitives in the feature folder; do not fork a primitive.
4. Add both languages.
5. Cover the render path with a `node:test` rendering test when the screen has meaningful copy or states.
6. Update this document's inventory and patterns.
7. Run `npm run typecheck`, `npm test`, `npm run build`.

## 10. Current gaps

- The agent portal is UI scaffolding with sample data; no agent, referral, attribution or commission API exists yet.
- Marketing pages, pricing, settings, team management and admin are not designed yet.
- Product categories are still free text in the catalogue.

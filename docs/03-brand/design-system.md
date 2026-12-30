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

> You are implementing UI in the KamerBiz web app (`apps/web`): React 19, TypeScript, Vite, Tailwind CSS v4 and shadcn/ui primitives. Read `docs/03-brand/design-system.md` first. Use the existing tokens (`bg-background`, `bg-card`, `text-primary`, `bg-accent`, `text-muted-foreground`, `border-border`), the components in `src/components/ui`, and the existing page patterns. Do not introduce a new colour palette, a second component library, or inline hex colours except brand-tinted artwork. Keep every string bilingual (`en`/`fr`), format money with `Intl.NumberFormat("fr-CM")` plus `" FCFA"`, and keep the vendor shell, storefront and tracking page visually distinct but from the same system. Verify with typecheck, tests and build.

## 2. Stack and file map

| Concern          | Choice                                                                           |
| ---------------- | -------------------------------------------------------------------------------- |
| Framework        | React 19 + TypeScript (strict), Vite 8                                           |
| Styling          | Tailwind CSS v4 through `@tailwindcss/vite`                                      |
| Component system | shadcn/ui conventions, hand-maintained                                           |
| Primitives       | Radix UI (`dialog`, `slot`), CVA, `clsx`, `tailwind-merge`                       |
| Icons            | `lucide-react`                                                                   |
| Type             | DM Sans Variable (UI) and Cormorant Garamond Variable (display), bundled locally |
| Tests            | `node:test` + `react-dom/server` rendering tests                                 |

Key files:

- `apps/web/src/styles.css` — Tailwind import, brand tokens, dark tokens, elevation, base layer, motion.
- `apps/web/src/lib/theme.ts` — theme store (`useTheme`, `initTheme`, `toggleTheme`).
- `apps/web/src/components/theme-toggle.tsx` — accessible light/dark toggle.
- `apps/web/src/components/ui/` — primitives: `button`, `card`, `badge`, `input`, `textarea`, `label`, `dialog`, `table`, `empty-state`, `status-badge`.
- `apps/web/src/components/brand/logo.tsx` — logo mark and wordmark.
- `apps/web/src/lib/utils.ts` — `cn()` class merge and `formatMoney()`.
- `apps/web/src/App.tsx` — vendor workspace shell and routing.
- Feature screens: `catalog/`, `orders/`, `dashboard/`, `storefront/`.

## 3. Brand foundations

Forest green and cream carry the KamerBiz brand. Pumpkin orange highlights the main action and reinforces the logo. Sage is a supporting tint of green. Keep warning, success and error colours tied to their respective meanings.

### Colour tokens

Defined in `src/styles.css` and exposed as Tailwind utilities.

| Token                 | Value     | Utility examples                   | Use                                          |
| --------------------- | --------- | ---------------------------------- | -------------------------------------------- |
| `--brand-forest`      | `#24523D` | `bg-primary`, `text-primary`       | Sidebar, primary buttons, headings           |
| `--brand-forest-deep` | `#1A3F30` | `bg-brand-forest-deep`             | Overlays, gradients                          |
| `--brand-sage`        | `#6B8F7A` | `bg-brand-sage`, `text-brand-sage` | Calm signals, active nav indicator, eyebrows |
| `--brand-cream`       | `#F5F1E8` | `bg-brand-cream`                   | Page canvas                                  |
| `--brand-pumpkin`     | `#F47721` | `bg-accent`, `fill-accent`         | Accent buttons and the logo leaf             |
| `--accent-ink`        | `#943C13` | `text-accent-ink`                  | Pumpkin text on light surfaces               |
| `--success`           | `#3C6B50` | `text-success`                     | Verified, paid, completed                    |
| `--warning`           | `#A9762A` | `text-warning`                     | Pending, submitted, low stock                |
| `--destructive`       | `#A9402F` | `text-destructive`                 | Rejected, failed, destructive actions        |
| `--muted-foreground`  | `#656A63` | `text-muted-foreground`            | Secondary text                               |
| `--border`            | `#E1DBCB` | `border-border`                    | Dividers and outlines                        |

Charcoal `#1F1F1F` is `--foreground`. Pumpkin-filled controls use dark text `#241306`.

Semantic tokens (`background`, `foreground`, `card`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`) follow shadcn/ui naming so generated components work without translation.

**Never** hard-code a hex value in JSX unless it is artwork (gradients, chart bars, logo) or a reviewed one-off tint. Prefer semantic utilities.

### Dark mode

KamerBiz ships a dark theme built on the same semantic tokens. The `.dark` class on `<html>` swaps the token values; nothing else changes in component markup.

| Token                | Light     | Dark      |
| -------------------- | --------- | --------- |
| `--background`       | `#F5F1E8` | `#12211B` |
| `--card`             | `#FFFDF9` | `#182A22` |
| `--foreground`       | `#1F1F1F` | `#E9EFE9` |
| `--primary`          | `#24523D` | `#8FC3A6` |
| `--secondary`        | `#ECE6D9` | `#1E332A` |
| `--accent`           | `#F47721` | `#FF8B46` |
| `--border`           | `#E1DBCB` | `#2A3D33` |
| `--muted-foreground` | `#656A63` | `#A0B2A8` |

Rules:

- Default to the system preference. `src/lib/theme.ts` persists an explicit choice in `kamerbiz-theme`; the inline script in `index.html` applies it before paint so there is no flash.
- Every shell repeats `ThemeToggle` beside its language control: workspace top bar, landing header, storefront header and tracking header. Labels come from the screen's `words` object (`themeToggle`).
- `--primary` is a light accent in dark mode, so text set on the fixed forest sidebar and hero panels uses `.on-forest`, which locally restores light `--primary-foreground`.
- Elevation utilities (`shadow-card`, `shadow-lifted`, `shadow-float`, `shadow-accent`) read `--elevation-*`, which dark mode retunes to black-tinted shadows.
- If a surface uses a hard-coded light gradient (hero artwork, chart tiles), add a `dark:` counterpart instead of changing the token. Use `dark:shadow-none` on white inset highlights.
- Accent text uses `text-accent-ink`, which resolves to `#FFAE78` in dark mode and on fixed forest surfaces.

### Typography

- UI family: `"DM Sans Variable"` via `@fontsource-variable/dm-sans`; utility `font-sans`.
- Display family: `"Cormorant Garamond Variable"` via `@fontsource-variable/cormorant-garamond`; utilities `font-display` and `display-title`.
- Workspace page title: `text-2xl sm:text-3xl font-bold tracking-tight`.
- Public editorial title: `display-title text-4xl sm:text-5xl text-brand-forest`; reserve the serif for the landing, storefront, product and checkout headings, not for dashboard/chrome.
- An italic serif word in `text-accent-ink` can carry one emphasis in a public headline (for example “Grow _together_”). Never gradient or outline text.
- Section title: `text-base font-semibold`.
- Body: `text-sm leading-relaxed text-muted-foreground`.
- Meta: `text-[11px] text-muted-foreground`.
- Eyebrow: `eyebrow` utility (11px, bold, uppercase, deep sage `#496B57` in light mode).
- Money and metrics: `font-extrabold tracking-tight`; add `tabular-nums` wherever values stack or align.
- DM Sans is loaded as a variable font; headings use `tracking-[-0.03em]`.

Use `text-balance` for large headings and `line-clamp-*` for product copy.

### Shape, spacing and elevation

- Radius: cards `rounded-2xl`, controls `rounded-xl`, pills `rounded-full`.
- Page padding: `px-4 sm:px-6 lg:px-8` (storefront and product pages use `max-w-7xl`; landing content `max-w-[1600px]` with a full-bleed hero, tracking `max-w-6xl`; workspace uses the full available width after the sidebar, with `px-4 sm:px-6 lg:px-7`).
- Card padding: `p-5 sm:p-6`; dense list rows `px-5 py-4`.
- Vertical rhythm: `space-y-6` between page blocks, `gap-3`/`gap-4` inside grids.
- Elevation: `shadow-card` (default surface), `shadow-lifted` (hover on interactive cards), `shadow-float` (dialogs and the welcome preview), `shadow-accent` (pumpkin CTAs).
- Shadows are warm and forest-tinted, never flat black; each token carries a 1px inset highlight so raised edges catch the light.
- Borders first, shadows second. KamerBiz should look calm, not floaty: no element is lifted off the page without a hover or dialog reason.
- Glass is reserved for sticky headers and the dialog overlay (`bg-background/75 backdrop-blur-xl saturate-150`). Content cards stay opaque.
- Sage hairlines (`.hairline-sage`) mark the top edge of dialogs, dark panels and hero surfaces; use at most one per surface.

### Motion

- Entrance animations: `animate-rise` (sections) and `animate-fade` (dialogs and overlays).
- `animate-pulse-soft` is only for live/status dots, never for large surfaces.
- Respect `prefers-reduced-motion`; the global stylesheet already disables motion.
- Hover transitions: 150–300ms, transform or colour only. Interactive cards use `card-interactive` (a 2px lift and `shadow-lifted`).

## 4. Component inventory

Components live in `src/components/ui` and are imported with the `@/` alias.

| Component                                                      | Use                                            | Notes                                                                                                                                                         |
| -------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                       | Every action                                   | Variants: `default`, `accent`, `secondary`, `outline`, `ghost`, `destructive`, `link`. Sizes: `sm`, `default`, `lg`, `icon`.                                  |
| `Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter` | Grouped content and panels                     | Use `Card` for any bordered surface outside the shell.                                                                                                        |
| `Badge`                                                        | Status, counts, labels                         | Tones: `default`, `accent`, `success`, `warning`, `destructive`, `muted`, `outline`.                                                                          |
| `StatusBadge`                                                  | Order, payment and fulfilment state            | Wraps `Badge` and maps status strings to tones.                                                                                                               |
| `PaymentMark`                                                  | Mobile Money operator mark                     | Yellow MTN MoMo or orange Orange Money tile with a monogram. Decorative; always pair with the written method name.                                            |
| `PaymentMethodCard`                                            | Pay-to details, method choice                  | Static card at checkout with a copy button; pass `onSelect` for the radio-style choice on the tracking page.                                                  |
| `Input`, `Textarea`, `Label`                                   | Form fields                                    | `Label` renders a stacked uppercase label; wrap the control.                                                                                                  |
| `Dialog` + parts                                               | Create/edit forms, evidence, mobile navigation | Radix handles focus and escape. Use `showClose={false}` only when the content provides its own close control.                                                 |
| `Table` + parts                                                | Dense tabular data (stock, order lines)        | On mobile, prefer stacked cards over wide tables.                                                                                                             |
| `EmptyState`                                                   | Zero-data states                               | Provide `title`; add `description` and one action when useful.                                                                                                |
| `Logo`, `BrandMark`                                            | Brand lockup                                   | Leaf-K mark with a forest upper leaf and pumpkin seedling leaf, plus a serif “KamerBiz” wordmark. Use `inverted` on forest surfaces and `compact` in headers. |

### Button rules

- One primary action per view. Secondary actions use `secondary`, `outline` or `ghost`.
- Destructive actions use `destructive` or `text-destructive` on ghost.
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

- Desktop uses a 248px forest sidebar and a 64px top bar. The sidebar collapses to a 76px icon rail; the choice persists in `kamerbiz-sidebar-collapsed`. Icons retain accessible labels and native tooltips. Mobile uses the expanded navigation in a full-height, left-edge dialog with focus trapping.
- The sidebar has a compact brand, a business switcher, grouped navigation, a store shortcut and a pinned account/sign-out footer. Only the navigation scrolls on short screens. Business options have their own bounded overflow.
- Navigation groups are Workspace, Sales channels and Manage, filtered by the existing role permissions. Rows are at least 40px high and use fixed-width icons, truncated labels and real unread/payment counts. The active row uses a sage edge and a forest-tinted fill.
- The top bar holds the current business/screen breadcrumb, language, theme, notifications and storefront access. Mobile retains the language/theme controls and menu action. A keyboard skip link targets the main content.
- Content fills the remaining width with `min-width: 0`; tables scroll inside their own container. No desktop content-width cap or decorative full-width revenue banner is used.
- Workspace surfaces use neutral extensions of the forest/cream palette: `--workspace-canvas`, `--workspace-card`, `--workspace-border`, and `--workspace-input`, each with a dark-mode counterpart. Public storefront and homepage retain their own surface tokens. Workspace dialogs use the same neutral surfaces.
- Workspace cards use 12px corners and restrained borders/shadows, controls use 8–10px corners, and numerical values use tabular figures. Shared card markup exposes `data-slot="card"` for the scoped workspace treatment.
- Overview leads with five operational metrics, followed by recent orders and stock attention in a responsive grid. Setup steps follow in two columns, with the existing weekly review and sales report below. Settings uses two columns on wider screens; catalogue and administration grids adapt to the available space. Catalogue cards use compact thumbnails and keep price, stock and actions together; import tools sit side by side rather than pushing the inventory down the page.
- Keep labels and copy concise. Put additional explanations behind explicit disclosure controls rather than filling the dashboard with paragraphs.

### Agent, commission and administration screens

The home page offers independent agent enrollment through `/agent`. A signed-in account can switch between the vendor workspace and agent profile from the sidebar. A selected business scopes the vendor commission settings, ledger and agent performance report. Agent offers link to the catalogue product and expose the server-issued share URL. Refund, dispute and payout forms display the relevant order or commission alongside the inputs.

Administrators use the same shell for platform totals, moderation, account status and audit history. Mutation forms require a reason for moderation and suspension. Notification lists and public tracking histories use paginated records. The language choice persists across workspace, storefront and tracking pages.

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

- Use a cream canvas and a compact sticky header. Show up to three catalogue photos in the cover and use a short forest banner for stores without photos. Place the store logo, name, location, description and available contact actions together below the cover. Show verification badges only when backed by verified store data.
- Place search and sorting over the catalogue, with categories in a desktop rail and as scrollable mobile filters. Product cards pair photography and a stock label with the name, FCFA price, a forest “Buy now” button and a secondary basket action. Use pumpkin for the detail page purchase action and the checkout step.
- Root path is `/store/{slug}` and a product is `/store/{slug}/p/{productId}`. Product links are real anchors; clicks update the URL with `history.pushState` and `popstate` restores the view.
- The catalogue only presents data the public store API returns: name, description, category, price, stock and image. Category counts, search and sorting are client-side views of that data. Do not invent ratings, reviews, favourites, discounts, colours, sizes or a multi-store marketplace.
- The public catalogue shows products with available stock. Use `Low stock` at five units or fewer. If stock changes during checkout, explain the change and refresh the catalogue.
- Same tokens, same buttons; do not import workspace chrome. The footer may use the fixed forest surface with `on-forest`.
- Guest checkout must never show sign-in or account prompts.
- Payment evidence stays private; the customer only sees their own tracking token view.

### Mobile Money payments

Mobile Money is the payment rail. Show it the way customers already know it from their own apps.

- **Operator marks.** `PaymentMark` renders MTN MoMo on `#FFCB05` with a dark monogram and Orange Money on `#FF7900` with white text. These two brand colours are the only exception to the palette rule; never tint surrounding text or surfaces with them. `PaymentMethodCard` adds a 2px top edge in the operator colour.
- **Amount first.** Both basket checkout and order tracking open the payment block with a forest gradient panel: the amount in `display-title` (serif, tabular), an “Amount to pay” label, and marks for the enabled methods only. Never show an operator mark the store has not configured.
- **Pay-to cards.** `PaymentMethodCard` shows the operator, recipient and number, plus a copy button. The number sits in mono so it can be read out and checked digit by digit.
- **Choosing a method.** Show enabled operators as radio choices at checkout. Show the selected recipient and number only after the API reserves stock and confirms the final amount. The same payment details remain available from the private tracking link while payment is due.
- **Vendor settings.** Two cards side by side (`md:grid-cols-2`): a tinted header with the operator mark, the method name and an on/off switch; then `Recipient name`, `Payment number` (mono, `tel` keyboard) and a full-width `Save method` button with a save icon. The tint is a low-alpha wash of the operator colour over the card, so it survives dark mode. The switch knob sits left when off and right when on; keep `role="switch"` with `aria-checked` and a label that names the method.
- **Payment evidence.** Require one payment screenshot (`JPG`, `PNG` or `WebP`, up to 5 MB). Do not ask the customer to type a transaction reference; the screenshot shows it. Keep submit disabled until an image is selected. Show the selected operator’s dial code and state that network fees are paid separately.
- **Honesty.** A receipt is not proof of payment. Say “the store checks its own Mobile Money account”; never imply automatic verification. Mark the flow “Payment not submitted”, “Payment submitted”, “Payment verified” or “Payment rejected” — never collapse it into the order status.

## 6. Content and localisation

- Every screen owns a `words = { en: {...}, fr: {...} } as const` object. Add both languages in the same change.
- English is the default; French must be a complete translation, not a partial fallback.
- Money: `new Intl.NumberFormat("fr-CM").format(value)` + `" FCFA"`, with the locale's narrow no-break space replaced by a regular space so serif headings keep the gap (`format(value).replace(/[\u202f\u00a0]/g, " ")`).
- Dates: `Intl.DateTimeFormat` with `fr-CM`/`en-CM` or `fr-FR`/`en-GB` as already used per screen.
- Prefer plain words over technical terms. Say "receipt" or "proof of payment", not "blob" or "evidence"; "store address", not "slug".
- Payment copy: “send the total on Mobile Money”, “upload the receipt”, “the store confirms the transfer”. Address the reader directly and keep sentences short.
- Avoid stock marketing filler (“seamless”, “empowering”, “unlock”). Say what the screen does and what happens next.
- Never promise growth, automatic payment confirmation, or that a screenshot proves payment.

## 7. Accessibility

- Target WCAG 2.2 AA contrast. Forest on cream, dark ink on pumpkin and pumpkin text ink on cream pass the normal-text contrast threshold.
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

- Pricing and team-management screens remain outside the current workspace.
- Product categories are still free text in the catalogue, so the storefront groups them exactly as the vendor typed them.
- A public multi-store marketplace (featured stores, cross-store search, ratings) is not implemented; the storefront is the supported public surface.

## Compact agent product lists and PDF receipts

Agent offers use a 64px thumbnail (80px on larger screens), product/vendor identity, price and a compact commission/attribution line. Long descriptions and conditions stay in a disclosure. Share/create controls remain at least 44px high and wrap their labels on phones. Promotions keep three earnings values side by side, with referral URL and Copy on one row; traffic and explanations expand on demand. Do not turn product photos into full-width banners or hide the commission, attribution window or earnings to save space.

Customer downloads are A4 PDFs generated locally on demand. Put the shop, order reference, Cameroon-local date and customer above an itemized table; put delivery, any nonzero historical vendor withdrawal fee, the final total, verification note and tracking link after the items. Align summary labels with the item names and amounts with the item amount column in one full-width block. New orders have no withdrawal charge. Repeat the reference and page number in the footer, and repeat table headings across page breaks. Use embedded licensed Liberation Sans fonts for French accents. Load the generator and fonts only when downloading. An order receipt must retain the distinction between an order confirmation and verified payment.

Receipt download uses an attached native download link with a PDF Blob and filename; it must not call `window.open`, replace the current location or use a library navigation fallback. Keep the checkout URL intact after downloading. Test this in Chromium and WebKit; browser-engine checks do not replace physical phone acceptance.

## Full-width public homepage

Business and agent pages use neutral white surfaces and DM Sans headings, with the existing forest and pumpkin brand accents. Scope these overrides to `.landing-surface`; the workspace and storefront keep their own surface tokens. Header, hero, content and footer fill up to 1600px with responsive gutters. Constrain paragraphs for reading and stack content on phones.

The hero pairs a concise account-specific introduction with a prominent retail photograph. On phones the photograph sits between the headline and signup copy, so it is visible without scrolling past the entire introduction. Use reserved image dimensions and a smaller WebP source on phones. Keep text outside the photograph.

The features section pairs concise capabilities with an interactive, explicitly labelled example of the shop, orders and agent terms. Use existing demo catalogue assets, never invented customer traction or testimonials. Example prices and commissions are illustrative; payment confirmation still requires the seller’s own account check. Preview buttons expose their pressed state, preserve keyboard focus and update the `preview` query parameter. Keep all preview text bilingual and use locale currency formatting.

Use one heading colour and weight, plain feature columns and restrained borders around the preview. The header exposes Businesses and Sales agents as explicit account-type links on desktop and phones, with the current page identified. Below the hero, the alternate account path uses a clearly named “For sales agents” or “For business owners” panel, a role icon, one short explanation and a filled registration action. Use the shared orange `accent` variant for homepage registration buttons. The sales-agent navigation link uses an orange tint when inactive and solid orange when selected or hovered. Keep workspace and sign-in actions secondary, and stack panel actions on phones. Three setup steps, native FAQ disclosures and a final registration action explain the flow without excessive text. Preserve 44px actions, a skip link, mobile safe-area gutters, dark-mode contrast and normal document scrolling.

Artwork provenance and the original generation prompt are recorded in [the asset note](assets/homepage-hero-prompt.md).

Design guidance: [Anthropic frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) and [Vercel web-design-guidelines](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md). Their guidance informed typography, restraint, semantic controls and the responsive accessibility review.

### Homepage reflow and motion

The homepage must reflow below 320px and with enlarged text. Do not hide page overflow to conceal layout defects: shrink flexible containers, wrap labels and amount rows, and keep every action inside its panel. The public landing surface overrides the global body minimum width; workspace sizing remains independent.

Use one coordinated hero entrance, once-only section reveals, staggered setup steps, short preview changes and FAQ feedback. `LandingSurface` observes section entry without hiding content before JavaScript runs; content remains available if observers are unavailable. Animate only opacity and transforms, keep image hover zoom inside its image frame, and avoid loops or automatic scrolling. All motion enhancements are scoped to `prefers-reduced-motion: no-preference`. Registration and navigation remain usable during animation.

### Identity form headings

Sign-in, password reset and registration keep the language selector inside the form card, beside the page heading. Use the native Keycloak heading utilities in a two-column grid: the heading wraps in the flexible first column and the selector remains on the right, vertically centred. Keep the selector out of the page-level brand area and preserve native keyboard and locale navigation. Test that the heading, language selector and fields stay within the card on desktop and phones.

### Guest continuity, receipts and review actions

Remember up to six recently visited public vendor or agent storefronts in this browser. Homepage shortcuts contain public store paths only, never private order tokens. Agent-to-vendor navigation offers a return link to the agent’s selection for up to 30 days; it does not create or extend commission attribution, which remains server-controlled per product. Tracking pages link back to the vendor store.

Hide order receipts while a checkout is unpaid. After payment evidence is submitted, show the PDF action on confirmation and private tracking pages. Prepare the PDF before the download/share click so native user activation is preserved. Offer native file sharing where supported; iPhone users choose Save to Files. Retain a normal download fallback and distinguish order confirmation from verified payment.

Payment rejection hides the payment-confirmation action until rejection is cancelled. Team invitations offer a copy action and manual selection fallback. Commission payouts use a stable system-generated record ID when no reference is supplied; do not ask vendors to type a transfer reference. A disputed commission stays paused until vendor and agent agree to close it. Either party proposes a resolution note; the other accepts or declines. Proposers may withdraw. Changes to the commission invalidate pending proposals. Keep resolution history, vendor contact and recorded payouts intact; platform administrators have no resolution action.

Vendor notifications represent work and exceptions: payment submissions go to reviewers, verified payments create one preparation handoff for other team members, and routine fulfilment updates stay in order history. Refunds and disputes notify the relevant roles without echoing the actor’s own action. Customer tracking, commission updates and stock/account alerts remain independent.

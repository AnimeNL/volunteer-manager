# Agent Guidelines (`app/schedule`)

`app/schedule/` is the volunteer schedule portal built around React Server Components backed by
`@lib/cache`, React View Transitions, and a **Material Design 3 (Material You)** visual language.

## The Festival
`app/schedule/` serves **AnimeCon**, an annual three-day Japanese pop culture, anime, cosplay, and
gaming festival in the Netherlands (`Europe/Amsterdam`). Keep features and copy **venue-agnostic**:
even when the festival returns to the same venue, areas, rooms, and layouts change substantially
year on year.

* **Timing & logical days**: Runs Friday to Sunday with different opening hours each day (typically
  Friday ~14:00–02:00, Saturday ~10:00–02:00, and Sunday ~10:00–19:00). Individual spaces often
  close earlier than the main grounds (for example the dealer room, or the game room on Sunday),
  while volunteer shifts extend beyond visitor hours for briefings, setup, and sweeps. **Logical
  festival days last until 04:00**, not midnight. Thursday (build-up) and Monday (tear-down) exist
  for preference collection, though `app/schedule/` does not currently add value on those days.
* **Programme & spaces**: Combines continuous all-day halls and facilities (dealer room, game room,
  expo/community spaces, food courts, cloakroom/bag room and lockers, dressing rooms, registration
  desk) with discrete timed sessions: theatre and stage events (ceremonies, concerts, cosplay
  competitions, shows), event rooms (panels, lectures, workshops), dedicated video rooms, and
  ticketed or capacity-limited sessions (such as 18+ tastings and cooking or craft workshops) that
  require door or age checks.
* **Scale**: Roughly **5,000 visitors per day** and **200–300 volunteers** using the portal. The
  largest team has around 75 volunteers, and several participating teams do not have shifts
  assigned.
* **On-site rhythms & queues**: Queues are a recurring reality at opening, during lunchtimes, and
  ahead of major theatre events. Certain teams carry walkie-talkies or wear yellow jackets. Most
  teams hold a briefing early on Friday, and all volunteers take part in a group picture.
* **Volunteer perks (non-goals)**: Volunteers receive a free festival ticket, a t-shirt, and swag
  to pick up. We do not issue vouchers or other compensation, and benefits are never tied to the
  number of hours worked (avoid designing hour-based reward tiers, counters, or voucher flows).

## Personas & CUJs
Use these three personas when agreeing on Critical User Journeys (CUJs) and evaluating new features
or integrations for `app/schedule/`. Usage is predominantly mobile and concentrated on site during
the festival (plus the few days beforehand). Because the venue has reliable free Wi-Fi with
near-complete coverage, offline support is not the highest priority.

* **Attendee**: Currently a signed-in volunteer with no assigned shifts (for example in a non-shift
  team, unscheduled, or planning off-duty time). This may eventually broaden to a wider festival
  audience, though we do not yet design or focus on non-volunteers.
  * *Core CUJs*: Browse the festival programme, find rooms on the venue map, star favourite events
    to plan their weekend, and access arrival essentials (ticket, hotel, FAQ, announcements).
  * *Design implications*: Keep navigation, programme browsing, and the home screen uncluttered by
    shift-management or operational UI that does not apply to them.
* **Volunteer**: A signed-in volunteer with scheduled shifts who uses the portal to understand and
  join their shifts, report incidents, and have a smooth volunteering experience.
  * *Core CUJs*: Check current and upcoming shifts (location, colleagues, relief/handoffs), handle
    shift changes (offering, swapping, claiming open shifts, or volunteering as backup), configure
    reminders and calendar sync, answer visitor questions using the programme/map/FAQ, and log
    incidents or handover notes in the Duty Book.
  * *Design implications*: Prioritise fast, scannable mobile interactions and low-friction
    self-service so volunteers can stay focused on the festival.
* **Senior**: A single-team volunteering lead managing their team’s on-site operation. A small
  number of cross-team and Operations leads also use the portal; features should work for them (for
  example, the combined Duty Book view) without needing to be explicitly designed around multi-team
  workflows.
  * *Core CUJs*: Spot and respond to shift changes and issues (unseen upcoming shifts, shift-offer
    approvals, backup availability), respond to venue help requests and Duty Book incidents, look
    up teammate contact details and private notes, update team event instructions, and consult
    operational references (vendor schedules, ticket holders).
  * *Design implications*: Most management belongs in `app/admin/`, and linking there is acceptable
    even though it is not ideal. Only duplicate management flows inside `app/schedule/` when the
    decision is sufficiently simple to make quickly on site (such as approving a shift offer or
    claiming a help request).
* **Mobile real estate & pushback**: Mobile screen space is limited, so visual elements that are
  not universally useful carry a high cost. Keep persona-specific or operational cards on Overview,
  and show them conditionally only for relevant users when something needs attention. Explicitly
  question and push back against proposed UI that does not benefit everyone, particularly when an
  alternative exists that does.
* **Key user journeys**: Consult `app/schedule/README.md` before changing how users interact with
  the portal. It documents the key user journeys, which we want to keep simple, discoverable, and
  consistent (update `README.md` whenever those journeys change).

## Community Tone, Trust & Privacy
* **Supportive community tone**: Volunteers are unpaid community members, not managed staff. Avoid
  surveillance-feeling UI, attendance scoring, leaderboards, or gamification. Frame operational
  helpers (such as *Haven’t checked schedule*) as supportive safety nets to prevent accidental
  misses rather than enforcement.
* **Privacy & on-site discretion**: Strictly uphold `VolunteerAccess` boundaries (team isolation,
  private Senior notes, phone number visibility, hidden Duty Book entries). Assume phones may be
  glanced at over a shoulder on a crowded floor, and avoid surfacing sensitive personal or incident
  details where they are not needed.

## Routing, Caching & Data Loading
* `app/schedule/layout.tsx` opts the schedule portal out of Cache Components instant
  navigation (`export const instant = false`). Individual pages should not export `instant` or
  `prefetch`.
* Await `params`, `requireScheduleAccess(eventSlug)`, and page data directly at the top of `async`
  Server Component pages rather than wrapping page bodies in `<Suspense>` skeletons. Reserve
  `<Suspense>` strictly for genuinely slow async operations (such as GenAI generation on `/advice`).
* Prefer `@lib/cache` (`CacheDescriptors.ts`, invalidated via `invalidateCache()`) for reusable
  server data. Avoid `'use cache'` / `'use cache: private'` in `app/schedule/`.
* **Vertical route co-location**: Keep domain queries, loaders, and helpers co-located with their
  owning route under `app/schedule/[event]/` (`advice/`, `areas/`, `duty-book/`, `events/`,
  `feedback/`, `help-requests/`, `hotel/`, `knowledge/`, `locations/`, `map/`, `overview/`,
  `scanner/`, `schedule/`, `search/`, `settings/`, `shifts/`, `ticket/`, `vendors/`,
  `volunteers/`) or top-level non-event routes (`duty-book/`, `help-request/`, `latest/`). Shared
  event-state queries live in `@lib/event` (`EventState`, `EventStateAtTime`). Keep
  `app/schedule/[event]/lib/` strictly for cross-route portal plumbing (`access/`,
  `m3ColorScheme.ts`, `format.ts`, metadata, and style helpers); never recreate `lib/data/` or
  centralise unrelated route queries into `lib/`.

## No API Routes for Data Fetching, Unified Access & Server Action Auth
* Do not add or call `/api/*` endpoints to fetch schedule data. Load data directly in React Server
  Components, and use Server Actions (following `app/AGENTS.md`) for mutations.
* All pages and Server Actions in `app/schedule/` are called by volunteers, not only
  administrators. Use `requireScheduleAccess(eventSlug)` (returning `{ access, currentTime, event,
  user }` with `VolunteerAccess` backed by `EventState`) as the single access entry point for pages
  and schedule Server Actions, or `requireVolunteerAuthentication*()` from `@lib/auth` when
  operating outside `[event]` scope. Never use `requireAuthentication*()` (which requires
  administrative access / `event.visible`) or separate access loaders.

## View Transitions
* Cross-page route transitions use a single uniform Material Fade Through animation handled
  centrally by `<Page>` (do not pass directional `transitionTypes` to `<Link>` or compute
  directional slide order).
* Anchor persistent shell chrome (`schedule-header`, `schedule-mobile-nav`) via
  `viewTransitionName`, respecting `prefers-reduced-motion`.

## Isolation & Dependencies
* Code in `app/schedule/` may only import from external packages, `@app/LinkProxy`, `@lib`
  (`app/lib/`), `@components` (`app/components/`), or other modules inside `app/schedule/`.
  Depending on anything else in `app/` (such as `app/admin/`) is prohibited.

## No `Environment` Dependency & SSR-Safe Theming
* Do not depend on `@lib/Environment` (`determineEnvironment()`) in layouts, themes, or the App
  Shell. Reading the `Host` header couples the shell to request-time headers.
* Use MUI CSS variables (`colorSchemes` + `cssVariables: { colorSchemeSelector: 'class' }`) backed
  by the root `<InitColorSchemeScript />` so the App Shell prerenders cleanly on the server without
  client-only gating (`if (!isClient) return null`).

## Design Language (Material Design 3 / Material You)
* The portal's visual design follows **Material Design 3 (Material You)**: dynamic tonal colour
  roles derived from the event/environment seed colour (`m3ColorScheme.ts`), surface-tone
  elevation over drop shadows, tonal containers (`m3.sheet`, `secondary.main` mixes), generous
  rounded corners and pill shapes (`kPillBorderRadius`), and Material Fade Through transitions.
* Design interactions and layouts to feel **app-like, not website-like**: focused, scannable views
  with native-feeling progressive disclosure and touch-friendly controls rather than dense web
  dashboards, multi-bar filter toolbars, or long unstructured pages.
* **Do not use borders around sections**: rely on tonal surface contrast (e.g. `background.paper`
  on `m3.sheet`) and whitespace to separate sections and cards rather than stroked outlines.
* New components and interactions should look and feel native to Material Design 3 / Material You
  in both light and dark colour schemes (avoid legacy M2 styling such as harsh outlines, heavy
  drop shadows, or unadapted high-contrast badges).

## Component Factoring & MUI Styling
* Default to plain React function components as Server Components. Only extract a component for a
  meaningful boundary: a `'use client'` leaf, a `<Suspense>` data or skeleton boundary, a reusable
  domain unit, or a repeated styled primitive. Avoid wrapper components created solely to style a
  one-off element. When passing `component={Link}` to a MUI component (such as
  `<MuiLink component={Link}>`) from a Server Component, import `Link` from `@app/LinkProxy` rather
  than `next/link` (see root `AGENTS.md`).
* Stay 100% on MUI for component styling. Do not use hoisted `const kStyles` objects (they signal
  that `styled()`, concise inline `sx`, or theme overrides should be used instead), and do not add
  CSS Modules (`*.module.css`). Reserve plain CSS files for global or animation rules that MUI does
  not express (such as `view-transitions.css`).
* Put app-wide MUI component defaults in `ScheduleTheme.tsx` (`components.*.styleOverrides`) rather
  than exporting custom `styled(MuiX)` wrappers.
* Use concise, plain-object inline `sx={{ ... }}` for small (1-3 property) layout, spacing, and
  responsive visibility tweaks, and for styling inside Server Components where `styled()` cannot be
  called. Never add `'use client'` solely to use `styled()`, and avoid function-valued `sx`
  (`sx={theme => ...}`); prefer theme shorthands (`color: 'text.secondary'`, `borderRadius: 1`) or
  CSS variables so styles remain RSC-serialisable.
* In Client Components, use `styled()` from `@mui/material/styles` for non-trivial styles, complex
  selectors, reusable primitives, and repeated list or grid items (static `styled()` objects bypass
  per-render `styleFunctionSx` overhead). Use `variants: [...]` and `shouldForwardProp` for
  prop-driven styles, and `theme.applyStyles('dark', ...)` with `(theme.vars || theme).palette.*`
  for colour-scheme styling; never branch on `theme.palette.mode`.
* Always use direct MUI subpath imports (e.g. `import Box from '@mui/material/Box'`) rather than
  barrel imports from `@mui/material`.
* When targeting MUI component slots or states in CSS selectors (`styled()` or `sx`), import the
  component's exported `*Classes` object (e.g. `listItemIconClasses.root`,
  `inputBaseClasses.input`) rather than hardcoding `.Mui*` class name strings.
* Prefer composing (nested) MUI layout primitives (`<Grid>`, `<Stack>`, `<Box>`) and MUI spacing
  and padding tokens (`spacing`, `p`/`px`/`py`, `theme.spacing(...)`) over reinventing flex/grid
  layouts or hardcoding pixel margins and padding in custom `styled()` wrappers.
* Use standard MUI `<Typography variant="...">` and icon `fontSize` presets (`small`, `medium`,
  `large`) rather than hardcoded custom `fontSize` values so the type scale stays consistent across
  the portal.
* Follow the canonical palette boundary: in `sx` / `styled()`, use MUI's semantic palette tokens
  (`primary.*`, `secondary.*`, `background.default`/`paper`, `text.primary`/`secondary`/`disabled`,
  `divider`, `action.hover`, `warning.*`, `error.*`, `info.*`), and on `<Typography color="...">`
  use the `<Typography>` colour presets (`textPrimary`, `textSecondary`, `textDisabled`, `primary`,
  `error`, `inherit`) rather than dot-path strings; reserve `m3.*` strictly for M3-specific
  surfaces/accents MUI does not model (`sheet`, `dock`, `dockActive`, `floatingNav`, `treeLine`,
  `ambientGlow*`, `tileAccentA-F`). Never hardcode hex/rgba colours outside `ScheduleTheme.tsx` and
  `m3ColorScheme.ts`.
* **Three-tier component & theme hierarchy**:
  1. Portal-wide shared UI lives in `@components/*` (`Avatar`, `FormGrid`, `ResponsiveDialog`,
     `ResponsiveFormDialog`, `ResponsiveConfirmationDialog`).
  2. Standard MUI defaults (`MuiAlert`, `MuiAlertTitle`, `MuiChip`, etc.) live in
     `app/schedule/[event]/ScheduleTheme.tsx` rather than custom wrapper components.
  3. App Shell chrome and navigation data live in `app/schedule/[event]/layout/`; shared schedule
     primitives live in `app/schedule/[event]/components/` (`ActionPillButton`, `Badge`,
     `CollapsibleCard`, `CopyButton`, `EmptyStateCard`, `ExpandableScheduleRow` /
     `ExpandableScheduleGroup`, `Header`, `IconBadge`, `InteractiveSurface` /
     `useActivityRippleKey`, `Page`, `ScheduleChips`, `ScheduleList` / `ScheduleListRow` /
     `ScheduleSection`, `ScheduleRowPrimitives`, `SearchField`, `SegmentedControl`, `TeamDot`);
     route-specific UI stays co-located in its route folder under `app/schedule/[event]/`. See
     **Required Shared Components & Systems** below for the mandated primitives.
* **Slot composition over boolean prop proliferation**: Compose `badge`, `leading`, `trailing`,
  `trailingAdornment`, and `striped` slots on `<ScheduleListRow>` / `<ExpandableScheduleRow>` (with
  exported helpers such as `<HiddenStatusIcon>`, `<FavouriteStatusIcon>`, `<TicketedStatusIcon>`)
  instead of adding domain-specific boolean props.
* **Avoid one-off `styled()` wrappers & responsive duplication**: Reserve `styled()` for genuinely
  non-trivial or repeated styled primitives. Compose single-use layout containers, labels, and
  status dots with `<Stack>`, `<Box>`, `<Typography sx={{ ... }}>`, and shared portal components
  (`<TeamDot>`, `<Badge>`, `<SegmentedControl>`), and use CSS Grid `gridTemplateAreas` to reposition
  a single element across breakpoints rather than duplicating mobile and desktop variants.
* **Keep projection modules concise**: Document interfaces and non-obvious helpers concisely
  without multi-line JSDoc blocks that merely restate self-evident field names (matching
  `areas/programmeData.ts`), and avoid splitting trivial 2–3 line expressions into single-use
  helpers.
* **Sanity-check LOC against plan estimates**: Before checking in, compare actual line counts
  against the planned estimate. If a module lands at roughly twice its expected size or more, trim
  boilerplate and over-fragmentation before committing.

## Required Shared Components & Systems
Use these shared components and systems consistently so layout geometry, spacing, and Material
Design 3 behaviour do not drift across routes:

* **`<Page>`** (`app/schedule/[event]/components/Page.tsx`): Wrap every event-scoped route page in
  `<Page>` for consistent mobile `m3.sheet` framing, View Transitions, pull-to-refresh, scroll
  reset, and bottom navigation clearance. Use its `header`, `banner`, and `edgeToEdge` props rather
  than rebuilding page shells per route.
* **`<Header>` & `<HeaderActionButton>`** (`app/schedule/[event]/components/Header.tsx`,
  `app/schedule/[event]/components/ActionPillButton.tsx`): Use `<Header>` for page titles, leading
  `<IconBadge>` (or `leading` override), parent breadcrumb links, descriptions, and right-aligned
  actions. Use `<HeaderActionButton>` for primary `<Header>` CTAs so desktop renders a labelled
  pill button and mobile collapses cleanly to a circular icon button.
* **`<EmptyStateCard>`** (`app/schedule/[event]/components/EmptyStateCard.tsx`): Use
  `<EmptyStateCard>` for empty, zero-result, or unavailable states (centred tonal medallion,
  optional status badge, heading, description, and optional action) rather than plain `<Alert>`
  banners, raw text, or ad-hoc empty cards.
* **`<CollapsibleCard>`** (`app/schedule/[event]/components/CollapsibleCard.tsx`): Use
  `<CollapsibleCard>` for collapsible section cards (`card`, `error`, and `segmented` surface
  presets, optional `collapsedFooter`, and animated chevron) rather than ad-hoc `<Card>` +
  `<Collapse>` pairs or MUI `<Accordion>`.
* **`<ScheduleList>` & `<ScheduleSection>`** (`app/schedule/[event]/components/ScheduleList.tsx`,
  `app/schedule/[event]/components/ScheduleSection.tsx`): Choose `variant` deliberately:
  * `variant="conjoined"` (the default): Use for dense, scannable, read-only or simple-navigation
    timelines, event sub-lists, volunteer rosters, and key-value settings cards.
  * `variant="segmented"`: Use for M3 Expressive separated rows that signal additional
    interaction, including any list using `<ExpandableScheduleRow>` or `<CollapsibleCard
    surface="segmented">`, rows with embedded action buttons (such as open shifts), top-level hub
    indexes, and outer grouping of nested conjoined `<ScheduleList>` blocks. Always place
    `<ExpandableScheduleRow>` inside a `variant="segmented"` list (or `<GroupedExpandableFeed>`).
* **`<Badge>`** (`app/schedule/[event]/components/Badge.tsx`): Always use `<Badge>` for numeric
  count pills and status or notification dots (standalone or icon-anchored with cutout rings,
  `liveDot`, and reduced-motion-safe animations). Never use raw MUI `<Badge>` or hand-rolled dot or
  count spans.
* **`<IconBadge>`** (`app/schedule/[event]/components/IconBadge.tsx`): Always use `<IconBadge>`
  (`sm`, `lg`, and `xl` sizes; semantic `tone`, team `customColor`, or explicit `surface`) for
  tonal icon circles and squircles rather than ad-hoc MUI `<Avatar>` or `<Box>` icon wrappers.
* **`<SegmentedControl>`** (`app/schedule/[event]/components/SegmentedControl.tsx`): Use
  `<SegmentedControl>` for mutually exclusive view or mode switches rather than MUI
  `<ToggleButtonGroup>`, `<Tabs>`, or custom pill switchers.
* **`<SelectableTile>`** (`app/schedule/[event]/components/SelectableTile.tsx`): Use
  `<SelectableTile>` for selectable option cards inside dialogs and pickers (such as backup slots
  or shift-swap candidates) rather than custom `<ButtonBase>` radio cards.
* **Responsive dialogs (`@components/*`)**: Use `<ResponsiveDialog>`, `<ResponsiveFormDialog>`, and
  `<ResponsiveConfirmationDialog>` (and `<ConfirmActionButton>` from
  `app/schedule/[event]/components/ConfirmActionButton.tsx` when pairing a trigger button with a
  confirmation dialog) so mobile renders M3 bottom sheets and desktop renders rounded modals. Avoid
  raw MUI `<Dialog>` or bottom `<Drawer>` unless a specialised overlay (such as the shell
  navigation sheet or a full-screen media lightbox) genuinely requires it.
* **Snackbars & toasts (`useScheduleToast()`)**
  (`app/schedule/[event]/components/ScheduleToastProvider.tsx`): Every explicit user action in
  `app/schedule/` (mutations, submissions, status toggles, cancellations, approvals, and clipboard
  copies) must be acknowledged and confirmed through a snackbar via `useScheduleToast()` from the
  layout’s `<ScheduleToastProvider>`, including actions that close a dialog or redirect to another
  route. Keep error feedback inline when an open dialog remains visible for correction, and use an
  error snackbar for in-place or background-transition actions without an open dialog. Relying on
  `<ScheduleToastProvider>` keeps queueing, key coalescing, tone styling, and mobile bottom-bar
  clearance consistent. Never mount local MUI `<Snackbar>` instances.

## Volunteer Feature Documentation
* `app/schedule/README.md` is the non-technical, volunteer-facing guide to the schedule portal and
  **must be kept up-to-date** whenever user-facing features, navigation entry points, or lead
  workflows in `app/schedule/` are added, changed, or removed.
* Keep `app/schedule/README.md` free of technical jargon, grouped by audience (all volunteers vs.
  team leads and operations), and written in concise “what it solves” / “how to use it” bullets.
* Technical documentation for Dry Run Mode and development settings lives in
  `app/schedule/[event]/settings/README.md`.

## Copy & Typography
* **British English**: All user-facing UI copy, comments, and documentation in `app/schedule/` must
  be written in British English (for example “Programme” rather than “Program”, “Favourites”,
  “Colour”, “Organised”, “Cancelled”). Keep code identifiers, URL query parameters, and persisted
  settings consistent with surrounding modules and `@lib/*` (for example `program` / `Program` in
  `?view=program`, `ScheduleProgram`, and `user-schedule-events-view`).
* **Typography**: Follow the repository-wide prose rules in root `AGENTS.md`, using typographic
  curly apostrophes and quotation marks (`’`, `‘`, `“`, `”`) in user-facing prose and avoiding
  em-dashes.

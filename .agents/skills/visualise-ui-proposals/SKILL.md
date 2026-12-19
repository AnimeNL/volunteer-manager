---
name: visualise-ui-proposals
description: Requires visualising UI proposals, layout plans, and design alternatives before implementation using interactive HTML mockups (generative_ui). Always activate when proposing new UI, redesigning existing components, or presenting visual options to the user.
---

# Skill Name: Visualise UI Proposals & Alternatives

## Instructions & Core Logic
Whenever you propose new UI, redesign an existing interface, or present visual alternatives to the
user for selection, you **must** visualise them before implementing code (never rely on prose alone).

1. **Use Generative UI (`generative_ui` skill)**:
   * Build a self-contained HTML artifact in the conversation's artifact directory with
     `UserFacing: true` and `RequestFeedback: false`, and embed it inline with `<agent-embed>` when
     compact (`<= 450px` tall) or link it as a standalone artifact when comparing multiple full
     layouts.
2. **Infer styling and layout from the codebase's MUI theme and existing pages**:
   * Locate the relevant MUI theme configuration for the target area and derive the visual language
     directly from it: read the colour palette (for both light and dark modes), typography, spacing,
     shape/border radii, elevation, and component overrides rather than guessing. For example,
     `app/schedule/` uses a Material Design 3 inspired theme, while `app/admin/` uses a more
     conventional MUI theme with its own nuances.
   * All pages are available in both **mobile and desktop** layouts and in both **light and dark**
     modes, using colours read from the theme. Make sure proposals respect these responsive and
     colour-scheme boundaries.
   * When adding to or modifying an existing page, inspect its components to infer the existing
     layout, hierarchy, and behaviour so the proposal fits naturally. When in doubt about the
     rendered appearance, you may spawn a browser to inspect the live page or ask the user for
     confirmation (or a screenshot).
   * Include realistic domain content (real team colours, shift names, roles, and states) rather
     than generic placeholder text.
3. **Make alternatives easy to compare**:
   * When presenting multiple options (e.g. 4–5 design variants), label each option clearly (A, B, C…)
     so the user can pick one effortlessly, and include interactive toggles where helpful (e.g.
     light/dark colour scheme, mobile/desktop viewport, single-team vs. multi-team states,
     hover/expanded/dialog states).
4. **Estimate implementation complexity for each version**:
   * For every mock or variant, include an estimate of the code complexity required to implement
     it, specifically calling out whether it relies mostly on MUI's built-in primitives or would
     require substantial custom styling or mark-up.
5. **Wait for selection**:
   * Present the visualised options and wait for the user's choice or feedback before writing
     production code.

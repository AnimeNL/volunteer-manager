---
name: visualise-ui-proposals
description: Requires visualising UI proposals, layout plans, and design alternatives before implementation using interactive HTML mockups (generative_ui). Always activate when proposing new UI, redesigning existing components, or presenting visual options to the user.
---

# Skill Name: Visualise UI Proposals & Alternatives

## Instructions & Core Logic
Whenever you propose new UI, redesign an existing interface, or present visual alternatives to the
user for selection, you **must** visualise them before implementing code—never rely on prose alone.

1. **Use Generative UI (`generative_ui` skill)**:
   * Build a self-contained HTML artifact in the conversation's artifact directory with
     `UserFacing: true` and `RequestFeedback: false`, and embed it inline with `<agent-embed>` when
     compact (`<= 450px` tall) or link it as a standalone artifact when comparing multiple full
     layouts.
2. **Match the target design system faithfully**:
   * Reflect the actual portal's design language (for `app/schedule/`, Material Design 3 / Material
     You with dynamic tonal surfaces, rounded corners, pill shapes, and subtle surface-tone
     elevation; for `app/admin/`, MUI desktop patterns).
   * Include realistic domain content (real team colours, shift names, roles, and states) rather
     than generic placeholder text.
   * Match the spacing, typography, and fonts used on the target page or area. Whenever in doubt,
     ask the user to take and share a screenshot so you can iterate accurately together.
3. **Make alternatives easy to compare**:
   * When presenting multiple options (e.g. 4–5 design variants), label each option clearly (A, B, C…)
     so the user can pick one effortlessly, and include interactive toggles where helpful (e.g.
     light/dark colour scheme, single-team vs. multi-team states, hover/expanded/dialog states).
4. **Estimate implementation complexity for each version**:
   * For every mock or variant, include an estimate of the code complexity required to implement
     it—specifically calling out whether it relies mostly on MUI's built-in primitives or would
     require substantial custom styling or mark-up.
5. **Wait for selection**:
   * Present the visualised options and wait for the user's choice or feedback before writing
     production code.

---
name: design
description: Use when building, restyling or polishing UI (pages, components, dashboards, landing pages, forms, copy, type, color, icons, mobile web). Gives product-fit direction and exact values for layout, type, color, surfaces, copy and accessibility.
short-description: Build and polish UI with exact values
---

# Design

Build interfaces that fit the product, with exact values instead of vague advice. This skill holds
the rules; `motion` owns animation, `design-review` judges the result, `ui-workbench` builds
throwaway state and variant pages, `taste` captures a reference style.

## Critical rules

1. **Read what the project already decided, first.** In order: `taste/<slug>/index.html` canvases
   (their `:root` values, header rules and the pieces the work needs), `DESIGN.md`, then existing
   tokens, theme files, the component library and the neighbouring screens. They override every
   default here. Never bring in a taste source's name, words or pictures.
2. **Exact values.** Every spacing, size, weight, radius, color, contrast and duration comes from a
   project token or a number in these references. "A bit more padding" is not a decision; `24px`
   (the next spacing step) is. A new value becomes a token, not a literal.
3. **Match the stack.** Use the project's framework, styling system, component library and icon
   set. Check `package.json` before importing. Add a dependency only when asked or clearly needed,
   and install it through the dev container or a make target, never `npm` on the host.
4. **Every state.** Hover, focus-visible, active, disabled, loading, empty, error and narrow width
   ship with the component, with realistic content (no lorem ipsum, "John Doe" or `99.99%`).
5. **Accessibility is not optional.** Native elements first, visible focus, keyboard paths,
   accessible names, contrast measured on the rendered pair, 320px width and 200% zoom survive.
6. **Finish with design-review.** After UI work, read `{{SKILLS_DIR}}/design-review/SKILL.md` and
   review the change (diff mode) before calling it done. If that skill is not installed, run the
   "Before you finish" tables of every reference you used.

## Route the work

Read only what the task needs.

| Task | Read |
| --- | --- |
| New screen or substantial change, no project direction yet | `references/direction.md` (brief, product-fit defaults, quality bar) |
| An aesthetic is requested or fits: soft/luxury, quiet minimal, brutalist/terminal | `references/styles/soft.md`, `minimalist.md`, `brutalist.md` |
| Spacing, grouping, alignment, responsive structure, RTL, overflow | `references/layout.md` |
| Type scale, fonts, line-height, tracking, wrapping, numerals | `references/typography/index.md` (+ files it links) |
| Palette, ramps, tokens, dark mode, contrast, gradients | `references/color/index.md` (+ files it links) |
| Radius, shadows, borders, image outlines, icons | `references/surfaces-icons.md` |
| Labels, buttons, errors, empty states, confirmations, plurals | `references/writing.md` |
| Semantics, keyboard, focus, forms, hit areas, screen readers, zoom | `references/accessibility/index.md` (+ files it links) |
| "Make it feel better", generic-looking UI, final polish pass | `references/polish.md` |
| Fluid, physical, Apple-like interaction, materials, depth | `references/apple.md` |
| Web app on phones: sticky hover, 100vh, input zoom, safe areas, tap delay | `references/mobile-web.md` |
| Choosing a library for primitives, toasts, drawers, command menus, charts, DnD | `references/libraries.md` |
| Toasts with Sonner: setup, calls, styling, troubleshooting | `references/sonner.md` |
| Any animation, transition, gesture or scroll effect | `{{SKILLS_DIR}}/motion/SKILL.md` |
| Show every state or variant of a component on a scratch page | `{{SKILLS_DIR}}/ui-workbench/SKILL.md` (user-invoked; suggest it) |
| Copy a style from a site, image or video; write DESIGN.md | `{{SKILLS_DIR}}/taste/SKILL.md` (user-invoked; suggest it) |

## Defaults when the project is silent

Starting points from the references; the project's own values win.

| Area | Default |
| --- | --- |
| Grouping | Gap between groups at least 2x the gap within one; space first, background shapes second, lines last |
| Spacing | One project spacing step per nesting level; `16px` is a sound base; `12px` between adjacent bordered controls |
| Actions | One primary action per view, the only filled accent; more than 3 secondary actions go in a menu |
| Text overflow | `min-width: 0` on text children, `minmax(0, 1fr)` on `1fr` tracks |
| Line-height | Display `1.1`, headings `1.2`-`1.3`, body `1.5`-`1.6`, unitless; `1.4`+ for anything wrapping 3+ lines |
| Tracking | Headings `24px`+ at `-0.01em` to `-0.02em`; uppercase labels `14px` or less at `0.05em`; body `0` |
| Measure | 60-75 characters per line for long text |
| Weights | `400`+ below `18px`; `100`-`300` only at `28px` and up |
| Numbers that change | `font-variant-numeric: tabular-nums` |
| Inputs on mobile | `16px` font size (prevents iOS zoom) |
| Color | `oklch()` ramps for a new system; primitives by hue, semantic tokens by role; components use semantic tokens only |
| Contrast | Body text 4.5:1, large text and UI boundaries 3:1, measured on the rendered pair |
| Nested radius | Outer = inner + padding + border, up to `24px` padding |
| Depth | Layered transparent `box-shadow` for elevation, borders for structure; `1px solid transparent` under shadows for forced colors |
| Hit area | 24x24 minimum (WCAG 2.5.8); aim 44x44 touch, 40x40 desktop, extended with a pseudo-element |
| Hover | Only under `@media (hover: hover) and (pointer: fine)` |
| Full height | `min-height: 100dvh`, never `100vh` |
| Overlays | `overscroll-behavior: contain` on scrolling dialogs, drawers and menus |

## Workflow

1. **Recon.** Stack, tokens, components, the taste and DESIGN.md files above, and the screens the
   change sits beside. Say in one line what you found.
2. **Direction** (substantial or new UI only). A short brief from `references/direction.md`:
   product and audience, tone, structure, palette and type, motion level, key states, what to avoid.
   Keep it to a few lines, then build.
3. **Build** in the project's idiom with the references for each area you touch. Prefer deleting,
   the platform's native element, or an existing token before adding anything new.
4. **Check the render** when you can: the agent's browser tool (for example Orca's browser) against
   the running app at 320px and desktop width, keyboard only, 200% zoom. In an Orca worktree get the
   port from `make ports`; never assume the default.
5. **Review.** `design-review` in diff mode (critical rule 6), fix real findings, rerun only on the
   new diff.

## Credits

Adapted from jakubkrehel/skills (skills/better-layout, better-typography, better-colors, better-accessibility, better-ui, better-writing) at 102958398bc713f27ac352d84c0d3efce0544e95, MIT, © 2026 Jakub Krehel; emilkowalski/skills (skills/emil-design-eng, apple-design, mobile-native, pick-ui-library, ask-sonner, ui-cheatsheet.md) at f2a50de0df80919bea4a498af1c7d2b38bce5ebf, MIT, © 2026 Emil Kowalski. Direction and style references from the earlier agent-arche `design` skill.

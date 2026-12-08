---
name: ui-workbench
description: Build a throwaway page for one component that shows every state, worst-case data or several design variants behind a live switcher, to look at and iterate on before shipping.
short-description: Scratch page for states, worst cases and variants
manual: true
argument-hint: "[states|break|variants] <component or description>"
---

# UI workbench

One component, rendered on a scratch page the user can flip through and the team can delete in one
step. Three modes share one harness:

| Mode | Use when | Page shows | Chrome |
| --- | --- | --- | --- |
| `states` (default for an existing component) | Working on the look of each state | One state at a time, every state a keypress away | Grouped switcher: `references/switcher.md` |
| `break` | "Stress-test it", "try the worst case", edge cases | Every scenario stacked in one column, breaks marked; worst-case data behind a toggle | Labels above each instance; `Demo / Worst case / Empty / One / 1,000 rows` segments in the switcher |
| `variants` (default for something new) | "Show me options", exploring directions | One variant at a time, full size, in realistic context | Picker: `references/picker.md` |

The mode comes from the invocation; with none, pick by the table and say which.

## Critical rules

1. **One component per run.** "The settings page" spans several: list them and ask which.
   Restate the target in one sentence: what it shows or accepts, where it renders, where its data
   comes from.
2. **Never touch production code.** The real component is imported untouched. The page, its
   fixtures and its chrome live in one folder (`/workbench/<slug>` or the framework's equivalent)
   and nothing outside imports from it. Gate it to development builds. In `variants` mode the
   variants themselves live in that folder until one is promoted.
3. **Feed data at the boundary the component already uses**: props first, then the app's own seam
   (seeded query cache, mock provider, request mocks). If the only way in is editing the component,
   say so and ask before adding a seam.
4. **Product-shaped data.** Real-shaped names, emails (`example.com`), amounts, timestamps and the
   item counts users actually have. Never "Item 1", "Test user" or three rows.
5. **Chrome is not part of the design.** The switcher and picker use their verbatim spec, never the
   project's tokens, and switching is instant (no animation on the content).
6. **Run it in the project's stack.** Start the app with its `make` targets; in an Orca worktree get
   the port from `make ports`. Without a project, build a single self-contained HTML file.
7. **Delete on the user's word**, not before: remove the folder and any seam they approved, then
   search for the route and fixture names so nothing is left behind.

## states

1. Find the states the code can already reach. Read the component and its data hooks:
   **Data** (loading, empty, error, one item, typical set, long enough to scroll or paginate, partly
   resolved, stale while refetching), **Account** (plan tier, role, permission, owner vs member),
   **Feature** (flags, trials, limits reached, locked). A state the code cannot reach is not a
   state: list it as missing, do not add a branch for it.
2. Write the set down first, one line each, named the way the product talks (`empty`,
   `enterprise`, `member-no-access`), grouped under the product's own headings. Combine kinds only
   where the code branches on the combination, never as a cross product. Say what you dropped.
3. Build the page: a client-side scratch route rendering one instance at production width (in Next,
   `"use client"`, or fixtures vanish across the server boundary). Loading and pending states hold
   still until the switcher moves.
4. Add the switcher from `references/switcher.md` (`__state` search param, arrow keys, `H` hides).
5. Flip through every state once in a browser (the agent's browser tool, for example Orca's
   browser). Mock data that never appears (live sync or a refetch overwriting the seed) is the usual
   failure; fix the plumbing. Then hand over the URL, the state list and the keys, and stop.

After any visual change the user asks for, flip through every state again: a fix for one state
often breaks another.

## break

1. Map every value the component renders, with its source, type, limit and whether it is
   optional. Find limits in validation schemas, migrations, API types and `maxLength`; "no limit
   found" is itself a finding, and a 50-character input saving to a 255-character column means
   longer values will arrive.
2. Keep only the scenario axes whose cue matches the component (`references/scenarios.md`) and say
   which you dropped. Build one worst-case fixture from `references/worst-case-catalog.md`, shaped
   exactly like the demo data, spreading different failures across the first rows. Add empty, one
   (pluralization) and huge (1,000+ rows if unpaginated).
3. Render every scenario once in a single column with a short label above each, at fixed container
   widths (the real one, 320px, the widest supported), so one load shows them all. No fonts,
   themes or probes of its own.
4. Look once, top to bottom, at 100% and 200% zoom, plus dark mode and RTL if supported. Note only
   what visibly broke ("email runs past the row's edge", never "spacing feels tight"); predictions
   are not findings. Mark each break under its label on the page in one edit. Name the cause and
   fix from `references/failure-signatures.md`. No browser: hand over the URL and scenario list
   without findings.
5. Report and stop:

| # | Severity | Scenario / field | Worst-case value | What happens | Fix (`file:line`) | Rules |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Broken | `email` | `bartholomew.fitzgerald@northwind-industries-holdings.example.com` | Pushes the menu off the row at 400px | `min-width: 0` on the text column, `overflow-wrap: anywhere` | `layout.md` |

Severity: **Broken** (unreadable, unreachable or wrong data), **Ugly** (readable but visibly wrong),
**Fragile** (one realistic step from breaking). Rules point into
`{{SKILLS_DIR}}/design/references/`. Then **Decisions for you** (truncate or wrap, what an empty field
shows, paginate or virtualize: one line each with a recommendation) and **What held up**. Fix only
on request (`fix all`, `fix 1, 3`), then re-check every scenario, demo data included. Keep the
worst-case fixture as a regression aid unless told otherwise.

## variants

1. Recon: stack, tokens, personality (playful or crisp bounds how far the boldest variant goes),
   and where the piece renders. No project: neutral grays, one accent, system font.
2. Default 3 variants, at most 5. Before any code, list each with a name that describes it
   ("Quiet", "Editorial", "Dense", never "Option A") and its axis (layout, density, personality,
   motion, interaction model). Two that differ only in color or copy are one direction: replace one.
3. Every variant fully works and individually meets the `design` and `motion` rules: real
   interactions, realistic content, right easing, reduced motion handled. All share the project's
   tokens.
4. Build the harness with the picker from `references/picker.md`, verbatim. One variant at a time,
   full size, in realistic surrounding context (a toast needs a page behind it, a card its
   siblings). Never side-by-side thumbnails.
5. Flip through all of them yourself; clean console. Present and stop, without picking a favourite:

| # | Variant | Axis | When it is the right choice | Its cost |
| --- | --- | --- | --- | --- |

6. On `keep <variant>`: integrate it where it belongs in the project's conventions, run the
   project's checks, then delete the workbench (unless told to keep it). On `riff <variant>`: a new
   round diverging around that direction, same harness.

## Before you finish

| Mistake | Fix |
| --- | --- |
| A scenario or state missing the content it was fed | The harness is broken: client component, seed not overwritten |
| Switcher or picker styled with project tokens | Restore the verbatim spec |
| One long row of tabs, one per state | Grouped list beside the component; a select above when it does not fit |
| The viewport resized scenario by scenario | Fixed-width containers on one page |
| A break in the table but not marked on the page | Note it under the scenario's label |
| Production code edited to produce a state or a break | Revert; change the data, not the component |

## Credits

Adapted from jakubkrehel/skills (skills/state-machine, skills/break) at 102958398bc713f27ac352d84c0d3efce0544e95, MIT, © 2026 Jakub Krehel; emilkowalski/skills (skills/break-ui, skills/prototype) at f2a50de0df80919bea4a498af1c7d2b38bce5ebf, MIT, © 2026 Emil Kowalski.

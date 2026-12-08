# Polish

The details users never notice consciously and always feel. Read this when the job is "make it feel
better", "it looks generic", or a final pass before design-review. Motion details live in the
`motion` skill; this file is everything else.

## Why it matters

- **Unseen details compound.** When a feature works exactly as someone assumes, they never think
  about it. A thousand of those correct defaults are what people mean by "it feels great".
- **Taste is trained.** Study why the best interfaces feel the way they do: inspect them, rebuild
  them, compare yours side by side. "It works" is not the bar.
- **Good defaults beat options.** Most users never customize. Ship the excellent default; add a
  setting only when a real user needs it.
- **Handle edge cases invisibly.** Pause timers when the tab is hidden, keep hover alive across the
  gaps between stacked items, keep pointer capture during a drag. Nobody notices; that is the point.
- **Cohesion.** The motion, type, radius and copy of a component match each other and the product's
  personality. A playful product can be rounder and bouncier; a dashboard stays crisp and quiet.
- **Look again tomorrow.** Fresh eyes catch what an afternoon of iteration hides. When you cannot,
  compare against the reference (a taste canvas, a screenshot of the source) at 1:1.

## Cheatsheet

| Problem | Fix |
| --- | --- |
| Old timestamps read "340 days ago" | Absolute date after a week |
| Numbers jitter when they change | `font-variant-numeric: tabular-nums` |
| Large headings look loose | Tighter tracking, about `-0.02em` |
| Body text is hard to read | Cap the measure at about 65 characters: `max-width: 65ch` |
| Button feels dead | Press feedback, `scale(0.96)` on `:active` (see the `motion` skill) |
| Avatar squished into an oval | `flex-shrink: 0` on the avatar |
| Text overflows its flex/grid cell | `min-width: 0` on the text child, `minmax(0, 1fr)` on the track |
| Gradient fade has a visible edge | Eased gradient: extra stops along an ease curve |
| "1 members" | `Intl.PluralRules` |
| `1284`, `NaN`, `undefined` in UI | `Intl.NumberFormat` in the user's locale; guard null |
| Full-height section jumps on iOS | `min-height: 100dvh`, never `100vh` / `h-screen` |
| Truncated value with no way to read it | Tooltip or detail view that is also keyboard-reachable |

## Generic AI tells

Defaults an agent reaches for when it has no direction. Avoid them unless the project's own taste
(DESIGN.md, `taste/`, existing components) uses them deliberately; the project wins.

- **Type and copy:** a `<small>` uppercase eyebrow over every `<h2>` (the most common tell);
  decorative taglines as page headers ("Operational clarity without the clutter"); startup clichés
  ("Elevate", "Seamless", "Unleash", "Next-gen"); explanatory mini-notes everywhere; Inter/Roboto/
  Arial by default when nothing chose them; muted gray-blue body text that fails contrast.
- **Surfaces:** neon or outer glows; pure `#000` on dark themes; gradient text on big headings;
  glassmorphism as the whole design language; dramatic shadows such as `0 24px 60px rgba(0,0,0,.35)`;
  the same 20-32px radius on everything; pill overload; colored glow dots for status.
- **Layout:** a KPI-card grid as the first dashboard instinct; three equal cards in a row; a centered
  gradient hero with two buttons; marketing heroes inside internal tools; overpadded sections; a
  mobile collapse that stacks everything into one long column with no hierarchy.
- **Content:** "John Doe", "Acme", round fake numbers (`99.99%`, `50%`), lorem ipsum, broken stock
  image links (use drawn placeholders or the project's assets), emoji as icons.
- **Fake substance:** charts that exist to fill space, donut charts with vague percentages, status
  badges on every table cell, nav badges that count nothing.

## Final pass before handing to design-review

- [ ] One primary action per view; secondary actions do not compete with it.
- [ ] Hover, focus-visible, active, disabled, loading, empty and error states exist where relevant.
- [ ] Text never clips or overlaps at 320px width and at 200% zoom.
- [ ] Touch targets at least 44x44px (or an expanded hit area).
- [ ] Colors and type come from the project's tokens; new values became tokens, not literals.
- [ ] Realistic content in fixtures and demos.
- [ ] No emoji in UI unless the product voice uses them.
- [ ] Dependencies checked against `package.json` before importing; framework version respected
      (no Tailwind 4 syntax in a Tailwind 3 project).

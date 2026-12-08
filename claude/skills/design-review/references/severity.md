# Severity by domain

How each domain maps onto the shared `HIGH` / `MEDIUM` / `LOW` scale in `SKILL.md`. Escalation triggers stay `HIGH` on sight whatever the surface.

## Accessibility

`HIGH` prevents a task, hides content from assistive technology or creates a systemic failure. `MEDIUM` makes an interaction meaningfully harder. `LOW` is isolated polish. This domain's share of the escalation triggers is `HIGH` on sight. That is a missing accessible name, a missing focus indicator and a pointer path with no keyboard path. It is also motion ignoring reduced motion, loss at 320px or 200% and meaning carried by color alone.

## Layout

`HIGH` blocks content or an action at a supported viewport. Clipping or overlap at 320px width or 200% zoom is always `HIGH`, as is truncated content with no way to the full value. So is content past a scroll edge or behind a disclosure with no visible cue. `MEDIUM` harms hierarchy, reading order or adaptability. `LOW` is isolated alignment or spacing polish.

## Writing

`HIGH` misleads the user or hides how to recover from an error. An error that names no way to recover is always `HIGH`, as is a destructive action with neither confirmation nor undo. `MEDIUM` makes copy harder to act on or to translate, or breaks voice, terminology or capitalization consistency. `LOW` is isolated wording polish.

## Typography

`HIGH` makes text unreadable, truncates content with no way back to it or clips text at 320px width or 200% zoom. The last two are escalation triggers, so they stay `HIGH` however minor the surface. `MEDIUM` misses an exact value under **Measured, not preferred** in `.claude/skills/design/references/typography/index.md`, or breaks the type system or the visual heading hierarchy. `LOW` is isolated polish.

## Color

`HIGH` makes content unreadable or assigns a misleading semantic color. `MEDIUM` is a noticeable theme, token or gamut failure. `LOW` is isolated polish.

Three symptoms are `HIGH` on sight whatever the surface, matching the escalation triggers. They are body or control text whose rendered pair fails its required ratio, state or meaning carried by color alone and a semantic color used against its meaning.

## Surfaces and icons

`HIGH` breaks an interaction, as a hover state stuck on touch does. `MEDIUM` is a behavior defect short of a broken interaction, such as scroll chaining, or a visible inconsistency in surfaces or icons. `LOW` is isolated polish.

## Motion

`HIGH` breaks an interaction, as a keyframe toggle that cannot reverse or a drag that lands between snap points does. Two of the escalation triggers land here and are `HIGH` on sight. One is motion that ignores `prefers-reduced-motion`, and the other is a state change carried by motion alone. `MEDIUM` is motion that gets in the way or visibly glitches, such as an animated high-frequency interaction, a snapping height or content that pops mid-transition. `LOW` is an isolated value that misses an exact rule or sits far from its starting point. Blur left running under the reduced-motion preference is `LOW` too.

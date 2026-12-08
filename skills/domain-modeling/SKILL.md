---
name: domain-modeling
description: Build and sharpen a project's domain model while designing. Use when discussing or changing domain terminology, writing or editing GLOSSARY.md, or recording or editing an ADR.
short-description: Sharpen domain terms, GLOSSARY.md and ADRs
---

# Domain modeling

Actively build and sharpen the project's domain model as you design: challenge terms, invent edge-case scenarios, and write the glossary and decisions down the moment they settle. Merely *reading* `GLOSSARY.md` for vocabulary is not this skill; any skill does that. This skill is for changing the model.

## Rules

- **Capture inline.** When a term is resolved, update `GLOSSARY.md` right then. Do not batch.
- **The glossary is a glossary.** No implementation details, specs, scratch notes or implementation decisions.
- **Create files lazily.** Create `GLOSSARY.md` when the first term is resolved and `docs/adr/` when the first ADR is needed. Never create empty scaffolding.
- **ADRs are rare.** Offer one only when all three ADR criteria hold (below). If a calling skill (such as wayfinder) says to defer ADR offers, defer them.

## Where the files live

Single context (most repos): `GLOSSARY.md` at the repo root and ADRs in `docs/adr/`.

Multiple contexts: a `GLOSSARY-MAP.md` at the root lists each context's `GLOSSARY.md` (for example `src/ordering/GLOSSARY.md`) and how the contexts relate. System-wide ADRs stay in `docs/adr/`; context-specific ones go in that context's `docs/adr/`. When the topic's context is unclear, ask.

Legacy names: a repo that has `CONTEXT.md` / `CONTEXT-MAP.md` and no `GLOSSARY.md` already has a glossary. Use it as is, and offer once to rename it with `git mv` (and update links to it). Never keep both.

## During the session

- **Challenge against the glossary.** When the user uses a term that conflicts with `GLOSSARY.md`, say so immediately: "The glossary defines 'cancellation' as X, but you seem to mean Y. Which is it?"
- **Sharpen fuzzy language.** For vague or overloaded terms, propose a precise canonical term: "By 'account', do you mean the Customer or the User? Those are different things."
- **Discuss concrete scenarios.** Stress-test relationships with specific scenarios that probe edge cases and force precise boundaries between concepts.
- **Cross-reference with code.** When the user states how something works, check whether the code agrees, and surface contradictions: "The code cancels entire Orders, but you said partial cancellation is possible. Which is right?"
- **Update `GLOSSARY.md` inline** using [references/GLOSSARY-FORMAT.md](references/GLOSSARY-FORMAT.md).
- **Offer ADRs sparingly.** Only when the decision is (1) hard to reverse, (2) surprising without context, and (3) the result of a real trade-off. If any is missing, skip it. Write it using [references/ADR-FORMAT.md](references/ADR-FORMAT.md), which also lists what qualifies.

Do not copy a glossary entry or an ADR into a memory card; the files are the source of truth.

## Credits

Adapted from mattpocock/skills (skills/engineering/domain-modeling) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

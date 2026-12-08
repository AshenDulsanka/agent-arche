---
name: implement
description: Implement requested code changes end to end from a prompt, spec or ticket, then run the standard verify flow. Use for feature work, diagnosed bug fixes, refactors and other tasks that edit code.
---

# Implement

Implement the work described by the user, spec or ticket, then take it through the standard flow.

## Before editing

- Read `CLAUDE.md` and applicable nested instructions. Inspect the live code and preserve
  unrelated user changes.
- Read `.claude/skills/karpathy-guidelines/SKILL.md` and follow it throughout. If it is not
  installed: surface assumptions, keep it minimal, touch only what the task needs, define how you
  will verify success.
- If `node .claude/arche/arche.cjs` exists, run `node .claude/arche/arche.cjs mem query "<task>"` and read the cards that apply.
- Read an additional skill only when the work matches it and it is installed:
  - `.claude/skills/design/SKILL.md` for UI/UX changes.
  - `.claude/skills/postgres-patterns/SKILL.md` for confirmed PostgreSQL work.
  - `.claude/skills/seo/SKILL.md` for search-specific work.
  - `.claude/skills/security-audit/SKILL.md` for trust-boundary or security-sensitive changes.

Missing companion skills never block the work; apply the same principles directly.

## Standard flow

1. **Build with tests.** Follow `.claude/skills/tdd/SKILL.md` where behavior is testable: bug fixes
   start with a failing regression test; feature work tests only at seams agreed with the user.
   Run typechecking and focused tests as you go, in the project's dev container or via make targets.
2. **Deslop the changed files.** Follow `.claude/skills/deslop/SKILL.md` on the files from
   `node .claude/arche/arche.cjs deslop files` (or the branch diff when the harness is missing).
3. **Check.** Run `node .claude/arche/arche.cjs check` and fix every failure it prints. Without the harness, run the
   project's lint, typecheck and test targets.
4. **Thermo review, once the feature is fully built.** Follow
   `.claude/skills/thermo-nuclear-code-quality-review/SKILL.md` when a whole feature is complete,
   not after each small step. Skip it for small fixes.
5. **Diff review.** Follow `.claude/skills/diff-review/SKILL.md` for non-trivial changes; otherwise
   do a focused Standards and Spec pass yourself.

Fix findings, rerun step 3, and report what you verified and what you could not.

## Durable knowledge

When a deliberate, non-obvious constraint would look like a bug to a future agent and names, tests
or types cannot express it, record it with `node .claude/arche/arche.cjs mem add` (when the harness is installed)
instead of adding agent commentary to the code.

## Delivery

Do not commit, push or open a PR unless the user or `CLAUDE.md` asks for it. When they do,
follow `.claude/skills/git/SKILL.md` if installed, otherwise the repository's documented workflow.

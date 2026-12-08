---
name: correct
description: Turn a mistake agents keep repeating in this repo into a type, lint rule or test instead of a prose rule. Use when the user corrects the same mistake again, or asks to make a class of mistakes impossible.
---

# Correct

The user keeps correcting agents in this repo for the same mistakes. Change the repo so the next
agent can't make them.

Assume every contributor is an agent that sees only the files it opened, copies the nearest example,
and takes the shortest path that compiles. Design the repo so a change that looks right from one
file is right for the whole repo.

## Critical rules

- **Enforcement beats prose.** A rule in `CLAUDE.md` fails silently when an agent skips it. A
  type, lint or test fails loudly.
- **Prove every new check fails on a real past mistake** (a reverted commit, a corrected diff), not
  only on an example you wrote.
- **The same command runs locally and in CI.** Add it to the project's check targets so
  `node .claude/arche/arche.cjs check` (or `make ci`) runs it.
- **Ask before** changing CI, adding dependencies or restructuring modules beyond the mistake's area.

## 1. Find the mistake classes

When invoked right after a correction, start from that mistake. Otherwise read recent commits,
reverts, review comments, `CLAUDE.md` and nested instruction files, memory cards
(`node .claude/arche/arche.cjs mem query "<area>"` when the harness exists), and comments that explain workarounds.
Group mistakes into classes. A class counts once it has happened twice.

## 2. Fix each class at the highest level that works

1. **Eliminate it with architecture.** One owner per piece of state, one supported way per task.
   Hide internals so the wrong import fails. Replace hand-synced lists with one source of truth.
   Delete old ways and dead code an agent would copy.
2. **Enforce it with types** so the bad state can't be written (branded types, exhaustive unions,
   narrower signatures).
3. **Lint or CI check** when bad code still compiles. The error message names the file, type or
   function to use instead. If the pattern is already common, fail only when a change adds more.
4. **Test the behavior.** Fix or delete any test that still passes when its behavior breaks, or
   that fails when only internals change.
5. **Docs or agent rules last**, only for genuine judgment calls.

## 3. Fix and prove

Fix the most frequent classes now, one commit each (commit only when the user or `CLAUDE.md`
allows it). Run each new check against the past mistake and show it failing, then passing on the
fixed code. Exceptions go on the offending line with a reason, an expiry date and a human's approval.

## 4. Keep the rule table

Keep a table in `CLAUDE.md` pairing each rule with what enforces it:

| Rule | Enforced by |
|---|---|
| Use `db.tx()` for writes | lint `no-raw-query` |

When the user corrects you, fix the mistake and add the row. If the rule was already there and
nothing enforces it, that is a repeat: fix it at the highest level in the same change. Drop a row
once its mistake can't happen.

## Reply

Each class with its evidence, the level you picked and why a higher level didn't work, and the
proof that the check fails on the past mistake.

## Credits

Adapted from cursor/plugins (pstack/skills/correct) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

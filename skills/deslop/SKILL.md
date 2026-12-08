---
name: deslop
description: Remove AI code slop and needless comments without changing behavior. Use after implementing, before review, or when asked to clean up code; first pass covers the whole repo one directory at a time, then only changed files.
---

# Deslop

Clean code so it reads like the best code already in the repo: no narration comments, no defensive
noise, no type escapes, no needless nesting. Behavior stays the same.

## Critical rules

- **Keep behavior unchanged** unless you are fixing a clear bug; say so when you do.
- **Minimal, focused edits.** No broad rewrites, no renames across the codebase, no new
  abstractions. Match the file's existing style.
- **Skip** generated files, vendored or third-party code, lockfiles, migrations already applied,
  fixtures and snapshots.
- After each batch, run `{{ARCHE}} check` (or the project's lint and test targets) and fix what
  you broke before moving on.

## 1. Pick the files

If `{{ARCHE}}` exists:

1. `{{ARCHE}} deslop status` prints `pending`, `in-progress <done dirs>` or `done <baselineCommit>`.
2. `{{ARCHE}} deslop files` prints the files to clean now:
   - **First pass** (`pending` / `in-progress`): the next directory of the whole repo. Clean it,
     check, then `{{ARCHE}} deslop mark <dir>`. Repeat directory by directory; the pass is
     resumable across sessions. When `deslop files` prints nothing, run `{{ARCHE}} deslop mark --done`.
   - **Afterwards** (`done`): only files changed since the baseline. Mark the pass done again
     (`{{ARCHE}} deslop mark --done`) once they are clean.
3. If the user asked to clean only the current change, use `{{ARCHE}} changed` instead and do not
   advance the first pass.

Without the harness, read `baseBranch` from `.agent-arche/config.json` (fallback: the remote's
default branch from `git symbolic-ref refs/remotes/origin/HEAD`), then clean the branch's changes
plus the working tree:

```bash
git diff --name-only "$(git merge-base HEAD <base>)"
git ls-files --others --exclude-standard
```

When the user names files or a diff, use exactly that scope.

## 2. Code pass

Look for, in the scoped files:

- Defensive checks, `try`/`catch` or fallbacks that are abnormal for a trusted code path, or that
  swallow errors the caller should see.
- Casts to `any`, `as unknown as`, non-null assertions or `# type: ignore` used only to silence the
  type checker. Fix the type instead.
- Deep nesting that early returns would flatten.
- Dead code your branch introduced: unused variables, parameters, imports, unreachable branches.
- Needless wrappers, single-use helpers and configuration nobody asked for.
- Anything else inconsistent with the file and its neighbours (naming, error handling, logging).

## 3. Comment pass

Delete comments that narrate, restate the code, mark sections, keep commented-out code, or justify
a workaround. Keep only the exceptions in `references/comment-pass.md`. Where a comment explains a
surprise in our own code, delete it and fix the code (rename, extract, type) so the surprise is
gone, or report the symbol as a reshape target if the fix is out of scope.

For a large scope, hand the comment hunt to a read-only subagent with
`references/comment-pass.md` as its brief, then apply the accepted findings yourself:
<!-- claude -->
use the Agent tool with `subagent_type: "Explore"` (say "do not edit files" in the prompt and check
`git status` afterwards).
<!-- /claude -->
<!-- codex -->
spawn the `explorer` agent (say "do not edit files" in the prompt and check `git status` afterwards).
<!-- /codex -->
If no subagent is available, apply the reference inline.

Review subagent findings before acting: reject edits to application logic, deletions of a listed
exception, and flags that do not name real code in scope.

**Constraint comments** (`do not remove`, `IMPORTANT`, `talk to X before changing`): trace the
symbol to check the claim. If it is about something we cannot change (vendor, protocol, platform),
keep it. If it guards our own code, offer the cheapest encoding instead (a type, a test, a lint
rule; see `{{SKILLS_DIR}}/correct/SKILL.md` when installed) and wait for the user's approval
before encoding it and deleting the comment. Otherwise report it as open.

## 4. Report

One to three sentences: files touched, what kind of slop was removed, comments deleted, anything
left open (reshape targets, unencoded constraints). With the harness, include the deslop status.

## Credits

Adapted from cursor/plugins (cursor-team-kit/skills/deslop) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Cursor; and cursor/plugins (pstack/skills/no-comments, pstack/agents/comment-sicko.md) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

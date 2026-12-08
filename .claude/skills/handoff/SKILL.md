---
name: handoff
description: Compact the current conversation into a handoff note so a fresh session can continue unfinished work. Use when the user asks for a handoff.
argument-hint: "[what the next session will focus on]"
disable-model-invocation: true
---

# Handoff

Write a handoff note so a fresh agent can continue the work. Write it only when unfinished state
would otherwise be lost; finished routine work needs none.

## Where

Write to `.agent-arche/handoff.md` in the current worktree, overwriting any older note. It is
gitignored and per worktree, so parallel Orca worktrees never share one, and the harness's
SessionStart hook points the next session at it. Make sure `.agent-arche/handoff.md` is listed in
`.gitignore`; if it is not, add it (or tell the user) before writing. Never commit the file.

## Contents

1. **Header**: the date and time you wrote it (with timezone), the branch and `HEAD` commit, and
   this warning: *"Every claim was true when written but may be stale. Check state (branches,
   PRs, issues, running containers) before acting on it."*
2. **Goal**: what the user wants, in one or two sentences.
3. **Done**: what is finished and verified, and how it was verified.
4. **Next**: the remaining steps in order, with the exact commands where they matter.
5. **Open questions and decisions**: anything waiting on the user, and decisions made with their
   reasons.
6. **Suggested skills**: only skills whose triggers match the remaining work, as file paths, e.g.
   `.claude/skills/diagnosing-bugs/SKILL.md` for an unresolved bug, `.claude/skills/implement/SKILL.md`
   for edits, `.claude/skills/diff-review/SKILL.md` after non-trivial edits.

If the user passed arguments, treat them as the next session's focus and tailor the note to it.

## Rules

- Don't duplicate what other artifacts hold (specs, plans, ADRs, issues, commits, diffs,
  memory cards). Reference them by path, ID or URL.
- Redact secrets and personal data: API keys, passwords, tokens, customer details.
- Durable facts that outlive this task belong in memory (`node .claude/arche/arche.cjs mem add`), not the handoff.
- Delete the handoff once the next session has picked up the work.

## Credits

Adapted from mattpocock/skills (skills/productivity/handoff) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

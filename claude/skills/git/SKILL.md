---
name: git
description: Branch, commit and pull request conventions and safe Git hygiene. Use when creating or reviewing branches, commit messages, PRs or PR descriptions, or squash commits.
---

# Git

Load only the reference the task needs. The repository's own docs and `CLAUDE.md` override
these defaults.

## Critical rules

- **Commit, push or open a PR only when the user or `CLAUDE.md` asks for it.**
- **One logical change per commit.** Stage only files you changed for this task, by path; never
  `git add -A` over someone else's work.
- **Never commit secrets**, `.env` files, logs, exports, customer data or `.agent-arche/handoff.md`.
- **Never skip hooks** (`--no-verify`), never force push, never rewrite pushed history, never run
  destructive commands (`reset --hard`, `clean -fd`, `branch -D`) unless the user explicitly asks
  and confirms.
- **Before every push**, run `node .claude/arche/arche.cjs check --full` (the harness blocks `git push` and
  `gh pr create` until it passes on the current tree). Without the harness, run every lint,
  typecheck, test and build step that CI runs, the same way (`make ci` when it exists).
- **Base branch** is `baseBranch` in `.agent-arche/config.json`, else the remote's default branch.
  Never assume `main`.
- Leave `user.name`, `user.email` and credentials as configured.

## Routing

| Task | Read |
|---|---|
| Create or review a branch name | `references/branch-conventions.md` |
| Write, amend, squash or review commit messages | `references/commit-conventions.md` |
| Open, update, describe or review a PR | `references/pr-standards.md` and `references/commit-conventions.md` |
| End-to-end workflow | all three |

For PR bodies and other prose, follow `.claude/skills/writing/SKILL.md` when installed.

## Worktrees

In Orca each task usually has its own worktree and branch. Work only in yours, never touch
uncommitted work in the main checkout, and use the project's make targets rather than raw
`docker compose` so containers stay per-worktree.

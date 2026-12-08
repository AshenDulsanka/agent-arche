# Diff mode

Reviews a change rather than a screen: what the change introduced or regressed in the interface.
Correctness, tests, security and performance belong to `diff-review`; name such a concern once and
drop it.

The author is asking "did I make this worse?". Report what the change caused and stay mostly quiet
about what it merely touched. Read the whole diff before forming an opinion of it.

## 1. Resolve the change scope

Accepted targets and how each resolves are in [scope-resolution.md](scope-resolution.md). When
`diff-review` routed here, use the range it resolved.

With no target, resolve in this order and stop at the first match:

1. If `node .claude/arche/arche.cjs` exists, `node .claude/arche/arche.cjs changed` lists the branch's files against the configured base
   branch (`.agent-arche/config.json` `baseBranch`, usually `development`) plus the working tree.
2. `HEAD` is ahead of `git merge-base origin/<base> HEAD`: review that range **plus** uncommitted
   changes, counting commits and uncommitted files separately.
3. The working tree is dirty: review the uncommitted changes.
4. Neither: there is no change. Do not fall back to `HEAD~1..HEAD`. State the facts (branch, count
   ahead, last commit, open PR from `gh pr status`) and offer: the open PR, the last commit by SHA and
   subject, a target the user names, or a screen review instead. Never report a review of nothing
   as `Approve`.

Record the base commit as `$BASE`. Exclude lockfiles, snapshots, generated output, vendored code and
binaries ([Excluded paths](scope-resolution.md#excluded-paths)) and name what you excluded. Keep
only UI files: components, styles, tokens, theme, copy and locale files, icons, fonts, images.

## 2. A diff is not a surface

A changed file is evidence; the surfaces it renders in are the subject. Expand one hop to direct
importers and callers. Expand a second hop only for design tokens, theme values and shared
primitives. Review at most five consumers in total, ordered by
[the rule in scope-resolution.md](scope-resolution.md#expanding-to-consumers), and state how many
you did not expand.

## 3. Read the removed lines

Regressions are invisible in the post-change state. Read the `-` side of every hunk against
[removed-signals.md](removed-signals.md). A signal is a lead: a removal is a `Regression` only when
nothing in the change replaces it, and the owning domain rules decide that.

## 4. Classify every finding

- `Introduced`: the change created it.
- `Regression`: the change weakened something previously correct.
- `Pre-existing`: present before and not made worse.

Status by cause, not by location: an untouched consumer of a changed token is `Introduced` or
`Regression`. To check whether a line predates the change:

```bash
git blame -L <line>,<line> "$BASE"..<head-ref> -- path/to/file
```

A `^` prefix marks a line unchanged since the base. For uncommitted work, drop the range; a line
marked `Not Committed Yet` belongs to the change.

## 5. Hold the change to its stated intent

Read the PR title and body, linked issue and commit messages, then look for the **incomplete**
change:

- A new variant, size or theme applied to some states but not all of hover, focus, active,
  disabled, loading and selected.
- A new user-facing string missing from the translation catalogue the project maintains.
- A new component with no empty, loading, error, disabled or narrow-width state.
- A control added to one surface but not to the siblings that carry its peers.

Do not report scope creep.

## 6. Never mutate the working tree

`git fetch` writes only to `.git` and is allowed. `gh pr checkout`, `git checkout`, `git switch` and
`git stash` rewrite the author's files and are never allowed. Read other refs with
`git show <ref>:path`.

Rendered verification is opt-in in diff mode: mark visual and runtime claims **Not verified** unless
the project exposes a cheap preview or the user asks for a rendered review. For `working` and
`branch` the checkout is the head, so render in place. For any other target, render in a separate
worktree (`git worktree add <tmp> refs/remotes/pr/<n>`) and remove it when done; in an Orca
worktree, start its stack only through the project's `make` targets.

## Before you finish

| Mistake | Fix |
| --- | --- |
| Scope counts only uncommitted files while `HEAD` is ahead of the base | Review the range plus uncommitted changes, with both counts |
| A report on `HEAD~1..HEAD` the user never chose | Offer the routes in step 1 |
| A changed shared component with no consumer expanded | Expand to its consumers and name the skipped ones |
| A deleted `aria-label`, `outline` or `prefers-reduced-motion` with no note | Route it through removed-signals.md |
| A finding on an untouched consumer of a changed token marked `Pre-existing` | The change caused it |
| `gh pr checkout` or `git switch` in the command log | Fetch the ref and read with `git show` |
| A cited line that does not match `git show <head-ref>:path` | Cite against the head ref in the scope block |

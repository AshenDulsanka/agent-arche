# Branch Naming Conventions

Default conventions. The repository's own docs and `{{AGENT_FILE}}` win where they differ.

## Format

```
<type>/<issue-number>-<short-description>
```

Include the issue number when a GitHub issue exists for the work.

## Type Prefixes

| Type | When to Use | Example |
|------|-------------|---------|
| `feat` | New user-facing feature | `feat/12-user-profile-page` |
| `fix` | Bug fix | `fix/auth-token-refresh` |
| `docs` | Documentation updates only | `docs/contributing-guide` |
| `chore` | Maintenance, dependency updates, tooling | `chore/upgrade-dependencies` |
| `refactor` | Code restructure with no behaviour change | `refactor/extract-validation-logic` |
| `ci` | CI/CD pipeline changes | `ci/add-type-check-workflow` |
| `perf`, `test`, `build` | As in the commit types | `perf/cache-product-feed` |

## Rules

- All lowercase — no uppercase letters in branch names.
- Hyphens only — no underscores, spaces, or other separators.
- No slashes except the single type prefix separator (`feat/`, not `feat/sub/name`).
- Short description: 2-5 words max, hyphenated.
- Cut from the latest base branch: `baseBranch` in `.agent-arche/config.json`, else the remote's default branch.

## Examples

### Correct

```
feat/12-user-profile-page
fix/5-auth-token-refresh
fix/missing-error-boundary
docs/architecture-overview
chore/upgrade-dependencies
refactor/api-error-handling
```

### Wrong

```
feature/add_user_profile       # underscore, wrong type prefix spelling
Fix/auth-token-refresh         # uppercase
my-fix                         # missing type prefix
feat/add-the-new-user-profile-page-with-settings-tab  # too long
```

## Lifecycle

1. Fetch, then cut from the base branch: `git fetch origin && git switch -c feat/42-short-description origin/<base>`. In Orca, each branch usually gets its own worktree.
2. Work in small, focused commits following `steps/commit-conventions.md`.
3. Open a pull request targeting the base branch when ready.
4. Delete branch after merge.

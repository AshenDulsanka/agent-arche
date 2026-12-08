# Pull Request Standards

Default standards. The repository's own docs, PR template and `{{AGENT_FILE}}` win where they differ.

## PR Title

PR titles must follow the same format as commit messages (Conventional Commits — see `steps/commit-conventions.md`):

```
<type>(<scope>): <subject>
```

Examples:
- `feat(workspace): add CTF vs general workspace type selection`
- `fix(sync): run wal_checkpoint before git push`
- `docs(readme): add Docker setup instructions`

## Issue reference

When the repository tracks work in issues, reference at least one in the description:

```
Closes #42
Fixes #17
Refs #55   (for issues that are related but not fully resolved)
```

If there is no issue, say what request the PR implements instead.

## PR Description Template

Use the repository's PR template when it has one. Otherwise include:

```markdown
## What changed
<!-- Describe what was changed at a high level. Be specific. -->

## Why
<!-- Explain the motivation. What problem does this solve? What user impact does it have? -->

## How to test
<!-- Step-by-step instructions to verify the change works correctly. -->
- [ ] Step 1
- [ ] Step 2

## Risks
<!-- Migrations, config or new environment variables, what was not tested, and whether merging deploys anything. -->
```

## Diff Size

- No PR should exceed **400 lines of diff** unless unavoidable.
- If a PR must exceed 400 lines, include a justification in the description explaining why it cannot be split.
- Prefer multiple focused PRs over one large PR.

## UI Changes

- **Screenshots or a screen recording are required** for any change that affects the user interface.
- Attach before/after screenshots where applicable.

## Review Requirements

- At least **one approval** is required before merging.
- The author must not merge their own PR without review unless working solo on a personal fork.

## Merge Strategy

- Follow the repository's merge strategy. Default: **squash merge**, so each PR becomes one meaningful commit on the base branch.
- The squash commit message must follow the commit conventions.

## Branch Cleanup

Delete the source branch after merging. GitHub can be configured to do this automatically.

## Draft PRs

Use draft PRs (`[Draft]` or GitHub Draft mode) for work in progress that needs early feedback. Do not merge a draft PR.

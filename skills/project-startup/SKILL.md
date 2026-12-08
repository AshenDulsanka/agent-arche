---
name: project-startup
description: First-run setup for a new or unconfigured agent-arche project: verify the configured checks, write the memory manifest and the few evidenced memory cards, and configure docs/agents context. Use once per project, when the user asks to set it up.
manual: true
short-description: First-run setup of checks, memory and agent docs
---

# Project startup

Use this once for a new or genuinely unconfigured project. Stop as soon as the existing `{{AGENT_FILE}}`, `docs/agents/` and memory already give enough context; report what is already there.

## Rules

- Never overwrite an existing convention, config value or memory card without explicit permission.
- Never fabricate rationale, commands, labels or past mistakes. Every fact cites repository evidence.
- Ask only what the repository cannot answer, one question at a time, with your recommended answer.
- Create only features that are installed. Facts obvious from the code do not go into memory.

## 1. Detect what is installed

- `{{ARCHE}}` exists: the harness script is installed (memory, checks, deslop state).
- `.agent-arche/config.json`: configured checks and base branch.
- `memory/manifest.md` and `memory/cards/`: memory.
<!-- claude -->
- `.claude/agents/`: subagents (`Explore`, `test-runner`, `reviewer`).
<!-- /claude -->
<!-- codex -->
- `.codex/agents/`: subagents (`explorer`, `test-runner`, `reviewer`).
<!-- /codex -->

Skip every step below whose feature is missing. Without `{{ARCHE}}`, configure `docs/agents/` only.

## 2. Investigate before asking

Read only the entry points that matter for configuration: `{{AGENT_FILE}}`, `README.md`, the package manifest or equivalent, the top-level source layout, the Makefile, compose files and `.github/workflows/`, existing architecture, domain, issue and contribution docs, the git remote and issue templates.

Determine: purpose and users, stack and deployment, the canonical lint, type-check, test and build commands (as make targets or dev-container commands, never `npm`/`npx` on the host), the base branch, the current focus, the tracker, the domain-doc layout, and durable constraints. Delegate a wide read to the
<!-- claude -->
`Explore`
<!-- /claude -->
<!-- codex -->
`explorer`
<!-- /codex -->
subagent when installed.

## 3. Verify `.agent-arche/config.json`

The installer detected `checks.fast`, `checks.full` and `baseBranch`. Compare them with what CI actually runs (`.github/workflows/`) and the Makefile:

- `fast` should be cheap (lint and type check); `full` should match CI (for example `make ci`).
- `baseBranch` should be the branch PRs target.

Propose corrections and edit only after the user agrees. Then run `{{ARCHE}} check` and `{{ARCHE}} check --full` and report the result. A failure that exists before any change is a finding to report, not something to fix silently.

## 4. Configure engineering context

Create or update only what is missing, from the templates in `references/`:

- `docs/agents/issue-tracker.md` from [references/issue-tracker-github.md](references/issue-tracker-github.md) or [references/issue-tracker-local.md](references/issue-tracker-local.md)
- `docs/agents/triage-labels.md` from [references/triage-labels.md](references/triage-labels.md)
- `docs/agents/domain.md` from [references/domain.md](references/domain.md)
- An `## Agent skills` block in the root `{{AGENT_FILE}}` that points at `docs/agents/`. If no root `{{AGENT_FILE}}` exists, ask before creating one.

Never invent tracker commands, labels or domain boundaries. Do not create `GLOSSARY.md` or `docs/adr/` here: the domain-modeling skill creates them when the first term or decision is resolved. If the repo has a legacy `CONTEXT.md`, note it in `domain.md` and offer the rename to `GLOSSARY.md`.

## 5. Bootstrap memory

`memory/manifest.md` is loaded every session: keep it under about 250 tokens. Record only:

- product purpose and primary users
- stack and deployment
- the canonical check, test and build commands (or "see `.agent-arche/config.json`")
- the current active area
- a few cross-cutting durable constraints

Create a card only for durable knowledge that will change future work and is not visible in the code: an architecture or product decision, a reusable project-specific pattern, a recurring non-obvious gotcha, or a constraint. Use `{{ARCHE}} mem add <kind> "<one-sentence summary>" --paths <globs> --tags <tags>`, then fill in the card body with the evidence. It refuses near-duplicates; do not force them. Expect zero to five cards on a first run, not a catalog.

Then run `{{ARCHE}} mem check` and fix what it reports, and `{{ARCHE}} mem query "project startup"` to confirm the cards surface.

## 6. Report

Report: what is installed, the checks result, files created or updated, cards added (IDs and summaries), unresolved gaps, and questions the user still has to answer. Do not claim memory is complete; it grows only when durable novelty appears.

## Credits

Tracker, label and domain templates adapted from mattpocock/skills (skills/engineering/setup-matt-pocock-skills) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

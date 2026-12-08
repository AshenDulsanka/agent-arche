---
name: diff-review
description: Review a branch, PR, commit range or working-tree diff on two separate axes, Standards and Spec. Use for review requests and as the last gate after non-trivial implementation.
argument-hint: "[branch | PR number | commit range]"
---

# Diff Review

Review only. Do not edit files unless the user also asks for fixes.

## Critical rules

- **A finding counts only if a run or a concrete trace proves it.** A run is a failing test, a
  repro script or command output showing the wrong behavior. A trace is a step-by-step walk through
  real `file:line` references that reaches the failure. Anything else is a question, not a finding;
  list it separately or drop it.
- **Only report code the diff adds or modifies.** Pre-existing problems in untouched code are out of
  scope unless the change makes them reachable.
- **Never present unfinished research.** "This breaks unless the backend handles it" is not a
  finding if you can read the backend. Read it.
- **Calibrate severity honestly.** Over-reported highs teach people to ignore you.
- Keep the two axes separate. A change can pass one and fail the other.
  - **Standards**: correct, maintainable, tested, consistent with the repo.
  - **Spec**: implements what was requested, nothing missing, no unrelated scope.

## 1. Establish the range

Use the range the user gave. Otherwise:

1. PR base, or the merge-base with the base branch: `baseBranch` in `.agent-arche/config.json`
   (`{{ARCHE}} changed` lists the files), falling back to the remote's default branch.
2. Plus staged and unstaged working-tree changes.

Verify the refs, read the commit list, and state exactly what you reviewed. An empty or unresolved
range is a blocker, not a pass.

## 2. Delegate when possible

For a non-trivial diff, run the review in a fresh context:
<!-- claude -->
use the Agent tool with `subagent_type: "reviewer"` when that subagent is installed.
<!-- /claude -->
<!-- codex -->
spawn the `reviewer` agent when it is installed.
<!-- /codex -->
Give it the range, the requirement (issue, spec or user request) and the path
`{{SKILLS_DIR}}/diff-review/SKILL.md`, and tell it
to follow this skill and return the report. Otherwise do the review yourself. Either way, check its
findings against the critical rules before passing them on.

## 3. Load evidence

- `{{AGENT_FILE}}`, nested instructions, and relevant contribution or architecture docs.
- `{{SKILLS_DIR}}/karpathy-guidelines/SKILL.md` when installed, for scope, simplicity and
  verification checks.
- The originating issue, spec, acceptance criteria or user request. Ask only for a missing fact the
  review truly needs.
- Affected callers, tests, schemas and sibling paths where the same failure could recur.
- Read only when they apply and are installed:
  - `{{SKILLS_DIR}}/security-audit/SKILL.md` when the diff touches auth, authorization, secrets,
    untrusted input, routes, SQL, file I/O, uploads, redirects, outbound calls, serialization,
    payments or sensitive data. If it is missing, recommend a dedicated security review rather than
    claiming one happened.
  - `{{SKILLS_DIR}}/postgres-patterns/SKILL.md` for confirmed PostgreSQL changes.
  - `{{SKILLS_DIR}}/design-review/SKILL.md` in **diff mode** when the diff changes UI (components,
    styles, templates, copy). Report its findings under Standards.

## 4. Standards axis

- Correctness: edge cases, state transitions, errors, concurrency, cleanup, compatibility.
- Breakage elsewhere: trace cross-module side effects of changed signatures, data shapes, wire
  formats and persisted data. For a risky small diff, use the method in
  `{{SKILLS_DIR}}/blast-radius/SKILL.md` when installed.
- **Devex and feature-flag leaks**: read `references/risk-checklist.md` and apply it to every diff.
- Tests at useful public seams, including missing regression coverage.
- Maintainability costs: duplication, misleading names, shotgun changes, leaky seams, speculative
  generality, pass-through layers, scope beyond the request.

Skip style already enforced by tooling. Repository conventions win over general taste.

## 5. Spec axis

- Missing or partial requirements.
- Behavior that contradicts the requirement.
- Unrequested scope or speculative functionality.
- Behavior that looks implemented but is not verifiably covered.

Cite the requirement for each finding. Without a separate spec, use the user's request. If there is
no requirement to compare against, mark the axis unavailable instead of inventing one.

## 6. Other reviewers

Finish your own review first, with fresh eyes. Then, if a PR exists and you have medium or higher
findings, read its review threads (`gh pr view <n> --comments`). Validate other reviewers' findings
against the critical rules, merge duplicates, include the valid ones you missed, and say who raised
them.

## 7. Report

Findings first, under `## Standards` and `## Spec`. Add `## Security` only when security-audit ran.

Each finding:

- severity and confidence;
- `file:line`;
- the proof: the command and its output, or the trace;
- concrete failure mode and impact;
- the smallest credible fix;
- missing test evidence, when applicable.

Order by severity within each section; do not merge or rerank the axes. Put unproven concerns under
`## Open questions`. With no findings, say so and name remaining test or environment gaps. End with
the reviewed range and what you ran.

## Credits

Adapted from cursor/plugins (pstack/skills/interrogate; thermos/skills/thermo-nuclear-review) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan and © 2026 Cursor.

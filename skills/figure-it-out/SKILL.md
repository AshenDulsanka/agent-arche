---
name: figure-it-out
description: Design and run an auditable playbook for work no narrower skill fits: a large migration, an ambitious multi-part change, or work reviewed after the user steps away. Scales rigor, runs a hypothesis loop, logs decisions. Use when the user says figure it out.
argument-hint: "[goal]"
manual: true
short-description: Design and run an auditable playbook for big work
---

# Figure it out

When the task matches no playbook, design one. The deliverable before any code is the workflow itself: phases that scale rigor to the task, run the scientific method, and leave a decision trail a human can audit after stepping away.

## Rules

- **Verify the artifact, never a self-report.** Yours or a subagent's. When something passes too easily, suspect the observation before the system.
- **A verdict is VERIFIED, NOT VERIFIED or INCONCLUSIVE.** Inconclusive is not a pass. Never hide a negative.
- **Don't block on the human for reversible steps.** Ask before one-way doors (data deletion, production settings, money, anything beyond the request); give a multi-hour run one checkpoint after framing.
- **Do the least rigor that the stakes allow, biased high.** Rigor is gates and artifacts, not "try harder". Don't redesign a settled design.
- **Log as you go** (Phase D), a row as each step lands, not all at the end.

## Start

Open a task list
<!-- claude -->
(`TodoWrite` when the session offers it; otherwise keep the list in your reply and update it each phase)
<!-- /claude -->
<!-- codex -->
(the plan tool)
<!-- /codex -->
with phases A to E below. Read the project's `{{AGENT_FILE}}` and, if `{{ARCHE}}` exists, run `{{ARCHE}} mem query "<goal>"` for known decisions and gotchas.

## Phase A: Frame

Ground first, then commit. Don't start the run until you can state:

- **Done** as a falsifiable predicate: a command, measurement or observation that is either true or false on the real product.
- **Scope**, quantified: rough units and effort, plus the blockers grounding surfaced.
- **Rigor level**: one-way doors and high blast radius get more gates; reversible low-stakes steps get fewer.

Present the framing and trade-offs to the user before committing to a long run.

## Phase B: Design the workflow

- Decompose into atomic, independently landable units. Sequence the riskiest unknown first. Scaffold and verification come before features.
- **Build the verification harness before the work**, with a baseline captured from the pre-change state, so every check reads "old value vs new value".
- For a one-way-door design decision, design it twice: sketch two or three genuinely different approaches and compare them (`{{SKILLS_DIR}}/codebase-design/references/DESIGN-IT-TWICE.md` when installed). Skip this for mechanical work whose shape is already concrete.
- **Decide what fans out.** Parallelize only across seams, never across shared state, and give each parallel worker its own worktree or branch. In Orca, that means separate Orca worktrees; otherwise subagents with `isolation: "worktree"` (Claude) or separate branches. Don't over-fan: noisy reads go to the cheap `Explore` / `explorer` / `test-runner` subagents; implementation stays in the main thread unless it splits cleanly.
- Write the phase list down. That list is what the human reviews. Add its steps to the task list between Phase C and Phase D.

## Phase C: Run the loop

Each unit is an experiment:

1. State the hypothesis.
2. Make the smallest change.
3. Measure against the predicate on the real artifact.
4. Keep it if it advanced; revert it if it didn't. Log the row.

Verify each unit before starting the next; never batch checks to the end. Run the project's checks with `{{ARCHE}} check` when it exists, otherwise the commands in `.agent-arche/config.json` or the Makefile (in the dev container or via make targets, never `npm`/`npx` on the host). For testable behavior, follow `{{SKILLS_DIR}}/tdd/SKILL.md` when installed.

Pair delegated work with a judge: check the worker's real output. If a worker games the gate, reset and harden its brief. If the gate itself is wrong, fix the gate in its own change rather than routing around it.

## Phase D: Keep the audit trail

Read [references/decision-log.md](references/decision-log.md) and keep the log it describes, a row per decision through every phase. figure-it-out work is usually ambitious enough to commit the trail so the reviewer can read it in the PR. The trail plus the diff is what lets the human come back and trust the work.

## Phase E: Verify and hand back

1. Check the whole against the Phase A predicate on the real product, not just the harness.
2. Encode any recurring correction as structure: a gate, a lint rule, a check, a script, or a memory card (`{{ARCHE}} mem add gotcha "<summary>"` when it exists) rather than a note.
3. Audit the log against the transcript (decision-log reference).
4. **Cross-vendor review of the trail.** Self-review is no substitute. Ask a reviewer on the other vendor's model to read the log and the diff (and the transcript path), and flag what the user should look at: decisions with weak or absent evidence, verification claimed without proof, choices that look risky in hindsight (premature, scope-creeping, papering over a symptom), and gaps a casual skim would miss. Not a redo of the work.
   - **In Orca:** start an Orca worker running the other vendor's agent
<!-- claude -->
     (Codex)
<!-- /claude -->
<!-- codex -->
     (Claude Code)
<!-- /codex -->
     with a read-only review brief and wait for its report.
   - **Otherwise:** a reviewer subagent in a fresh context:
<!-- claude -->
     the Agent tool with `subagent_type: "reviewer"` when installed, else `general-purpose` with "read only; do not edit files".
<!-- /claude -->
<!-- codex -->
     spawn the `reviewer` agent when installed, else a default agent with "read only; do not edit files".
<!-- /codex -->
     Say that it is the same vendor.

**Reply:** the playbook you designed, the rigor level and why, the decision-log path, what is VERIFIED against the predicate, and what is still open. End with an **Attention** section: first line `reviewed by <agent and model>`, then each reviewer flag pointing at specific rows or moments. "No flags" is a valid value; the reviewer line is not optional.

## Credits

Adapted from cursor/plugins (pstack/skills/figure-it-out and pstack/skills/show-me-your-work, including scripts/log.sh rewritten in Node) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

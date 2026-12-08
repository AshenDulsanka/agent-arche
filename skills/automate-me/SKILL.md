---
name: automate-me
description: Turn the user's working style and preferences into a personal <handle>-mode skill agents can follow, mined from recent session transcripts and a short interview, or refresh an existing one. Use when the user says automate me or wants agents to work their way.
argument-hint: "[handle]"
manual: true
short-description: Turn your working style into a personal mode skill
---

# Automate me

A guided flow that turns the user's working conventions into one `<handle>-mode` skill (for example `jay-mode`) written into `{{SKILLS_DIR}}/`. It sequences mining, a short interview and careful authoring; the result is operational rules, not a manual.

## Rules

- **Read only this workspace's transcripts.** Never glob across other projects' transcript folders: that reads unrelated private chats.
- **Don't overfit.** A preference stated once and contradicted elsewhere is noise. Codify only what shows up repeatedly or the user states directly.
- **Never copy secrets, tokens, customer data or private names** from transcripts into the skill.
- **Name conventions generically.** Imperatives say "the user", not the user's first name.

## Flow

### 0. Check for an existing skill

Look for `{{SKILLS_DIR}}/**/*-mode/SKILL.md` and the personal skills folder
<!-- claude -->
(`~/.claude/skills/*-mode/SKILL.md`)
<!-- /claude -->
<!-- codex -->
(`~/.agents/skills/*-mode/SKILL.md`)
<!-- /codex -->
matching the user's handle. If one exists and the user did not already say "update", ask: **update it** (default) or **start fresh** (rare; ask why first).

Update mode changes the rest of the flow: step 1 mines only history since the skill last changed (`git log -1 --format=%cI <path>`, or the file's modified time); step 2 asks what changed or is missing; step 4 edits in place, keeping sections the user has not contradicted, revising those with new evidence, and adding sections only for genuinely new rules.

### 1. Mine their history

Locate this workspace's transcripts:
<!-- claude -->
`~/.claude/projects/<slug>/*.jsonl`, where the slug is the workspace path with every character other than a letter or digit changed to `-` (`/home/you/proj` is `-home-you-proj`).
<!-- /claude -->
<!-- codex -->
`~/.codex/sessions/<yyyy>/<mm>/<dd>/rollout-*.jsonl` files whose first `session_meta` line has this workspace as `cwd`.
<!-- /codex -->

Survey the last 2 to 4 weeks, split into 3 slices so each has enough material. Give each slice to its own read-only subagent in parallel, with the file list for its slice and the signals below; each returns a short list of patterns with evidence pointers (file and approximate timestamp), never raw transcript text:
<!-- claude -->
the Agent tool with `subagent_type: "Explore"`.
<!-- /claude -->
<!-- codex -->
spawn the `explorer` agent.
<!-- /codex -->
Mine inline, one slice at a time, when no subagent is installed.

Signals worth hunting:

- Response preferences: length, tone, format, "simpler please" corrections
- Delegation habits: subagents, models, parallel sessions, Orca workers
- Verification posture: what "done" means, tests vs live repro, reviewers
- Code and prose discipline: style, principles cited, lint and format tools
- Process conventions: worktrees, branches, commits, PRs, review and merge flow
- Meta preferences: fixing skills mid-task, proposing new ones

Cross-check across slices. A pattern seen in two or more slices is high confidence; a lone signal is weak and usually dropped.

### 2. Ask the user directly

Mining misses intent that has not come up yet. Ask one or two structured questions with 4 to 6 options each, multi-select for category questions:
<!-- claude -->
`AskUserQuestion` (plain text with the same options in `-p` mode).
<!-- /claude -->
<!-- codex -->
`request_user_input` when the session offers it; otherwise plain text with numbered options.
<!-- /codex -->
Start broad ("Which areas matter most?"), then follow up on the chosen areas with specific options. Finish with one free-form question for anything the options missed. Don't dump 20 questions.

### 3. Cluster findings

Group the combined signals into sections, using only those that apply: **Response style**, **Autonomy**, **Understand first**, **Subagents**, **Prose and code discipline**, **Review and verify**, **Process**, **Skills**. Add a section only when the user has a specific, non-default rule there. "Communicate clearly" is not a section; "Short paragraphs. Tables when comparing options. Bullets only for parallel items." is.

### 4. Draft the skill

Write `{{SKILLS_DIR}}/<handle>-mode/SKILL.md` (or the personal skills folder if the user prefers a personal skill; keep an existing skill's location). Follow skill best practice:

- **Frontmatter:** `name: <handle>-mode` (matches the folder), and a `description` of one or two sentences that triggers on the user's name, `<handle>-mode` and "work in their style", not on generic keywords like "write code". Keep it one YAML scalar; quote it when it contains `:` or `#`.
<!-- claude -->
- **Invocation:** add `disable-model-invocation: true` unless the user wants the mode applied on every turn.
<!-- /claude -->
<!-- codex -->
- **Invocation:** add `agents/openai.yaml` with `policy:` / `allow_implicit_invocation: false` unless the user wants the mode applied on every turn.
<!-- /codex -->
- **Body:** under about 150 lines. Imperative, concrete rules, most important first. One rule per line where possible. No filler, no metaphors, no restating other skills.
- **Reference, don't inline:** point at other skills and docs by path (`{{SKILLS_DIR}}/<skill>/SKILL.md`) instead of pasting them. Put long material in `references/*.md` and say when to read it.
- **Evidence-backed:** every rule traces to a repeated signal or a direct answer from step 2.

### 5. Iterate on prose

Read every line as the agent that will follow it: cut anything it cannot act on, any hedge, any line that repeats another. Show the draft and take feedback; expect several rounds. A mode skill is not a manual.

### 6. Land it

Commit the skill on a branch and open a PR following the project's own git rules (`{{AGENT_FILE}}`). A personal skill outside the repo needs no commit.

## Evaluation

A mode skill is subjective. Vibe-check with the user: does it read like them, did it miss anything? Then ship. Tune the description only if triggering turns out wrong in practice.

## When not to use

- A task-specific skill (not working conventions): write a regular skill, no mining.
- One narrow workflow ("how I write commit messages"): a regular skill, not a mode skill.

## Credits

Adapted from cursor/plugins (pstack/skills/automate-me) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

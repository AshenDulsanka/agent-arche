# Decision log

Read at the start of Phase D, and again before handing back. One canonical log per effort: a reviewable trail of decisions for long or unattended work.

## Format

A single TSV file, one row per decision. Cells stay single-line. Evidence is a pointer, not prose. Columns:

- **ts**: ISO 8601 UTC timestamp.
- **phase**: the phase or workstream.
- **decision**: what was chosen or done, one line.
- **why**: the reason in plain words.
- **evidence**: a pointer that proves it: commit SHA, PR number, `file:line`, or an artifact, trace or screenshot path. Never a paragraph.
- **result**: the outcome or predicate state: `tests green`, `reverted`, `pixel-diff 0`, `INCONCLUSIVE`, `open`.

Example, plain-spoken so a reviewer reads it at a glance:

```
ts	phase	decision	why	evidence	result
2026-05-24T09:02:00Z	frame	counted the work first, about 100 components and roughly 75 hours	wanted the size before starting a long run	commit 3a9f1c2	found 5 things to sort out first
2026-05-24T09:40:00Z	harness	took screenshots of the old version before changing anything	so old and new can be compared and any visual change caught	scripts/snapshot.sh, baseline/	saved 120 reference screenshots
2026-05-24T11:15:00Z	widget	moved the widget styles over without changing how it looks	keep the change small and the result identical	commit 7c21e0a, pixel-diff 0	looks identical, tests pass
2026-05-24T12:30:00Z	widget	threw out a helper's work because its screenshots were blank	checked the real files instead of trusting its summary	worktree reset	reverted, tightened the brief
```

## Logging a row

```bash
node "{{SKILL_DIR}}/scripts/log.cjs" <logfile> <phase> <decision> <why> <evidence> <result>
```

It stamps `ts`, writes the header on first use, strips tabs and newlines, and quotes cells starting with `=`, `+`, `-` or `@`. Appending a row by hand works too, but then guard against those same bytes when cells come from generated or user-supplied text.

Write each row the way you would tell a teammate what you did: plain words, concrete actions, no jargon. Log decision points and checkpoints, not every action: a fork chosen, a unit completed with its verification result, a pivot or revert with its trigger, a blocker surfaced, a gate fixed. For loop runs, one row per iteration. Skip the trivial.

## Runs and `start` rows

A run is one agent conversation, including its later turns. A pickup, a replacement agent or a new chat starts a new run. When a run adds to a log that already has rows, its first row has phase `start`, and so does its first row after another run's `start` row. So a run that returns to a log in a later turn first reads the last rows to see whether another run wrote since. A `start` row names the `ts` range of earlier rows this run did not write, and its evidence names this run (session id or Orca worktree). Use phase `start` for nothing else.

## Where it lives

By default the log is a working file, not committed: `decisions.tsv` in the work dir, or `.audit/<task-slug>.tsv` when several efforts run at once. Keep it out of git (add the path to `.gitignore` if needed). Commit it only when the work is ambitious enough that a reviewer needs the trail to trust the result; figure-it-out work usually is.

## Rules

- Append-only. A wrong call gets a new row that supersedes it. Never edit or delete history.
- Prefer evidence produced by committed scripts over hand-made one-offs.

## Audit the log against the transcript

Before handing back, check that the log told the truth. Read only this run's transcript:
<!-- claude -->
`~/.claude/projects/<slug>/<session>.jsonl`, where the slug is the workspace path with every character other than a letter or digit changed to `-` (`/home/you/proj` is `-home-you-proj`). The newest `.jsonl` directly in that folder is the current session; `<session>/subagents/` holds subagent transcripts.
<!-- /claude -->
<!-- codex -->
the newest `~/.codex/sessions/<yyyy>/<mm>/<dd>/rollout-*.jsonl` whose first `session_meta` line has this workspace as `cwd`.
<!-- /codex -->
Never glob across other projects' transcripts: that reads unrelated private chats. Walk this run's rows (from its `start` row, or the first row if it created the log, up to the next `start` row of another run):

- Every row maps to a real decision or action.
- Each row's evidence resolves and shows what the row claims.
- A fork, pivot or abandoned approach that shaped the work but is not logged is a gap: add it.

Correct the log, not the story. The audit never edits or removes a row; a wrong or invented row gets a superseding row with what actually happened and a pointer that resolves.

## Reviewing the trail

Read top to bottom, follow the evidence pointers, spot-check. GitHub renders a committed TSV as a table; `column -s$'\t' -t decisions.tsv` renders it in a terminal.

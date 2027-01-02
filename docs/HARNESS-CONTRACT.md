# Harness contract (what skills may rely on)

Skills are installed with or without the hooks. Every command below is optional at runtime:
a skill says "if `{{ARCHE}}` exists, run …; otherwise …" and still works without it.

## `{{ARCHE}}` commands

One Node script with no dependencies, installed at `.claude/arche/arche.cjs` (Claude Code) or
`.codex/arche/arche.cjs` (Codex).

| Command | Does |
|---|---|
| `mem query "<task>" [--paths a,b]` | Top memory cards for a task: `ID  summary` lines |
| `mem show <ID>` | Full card |
| `mem add <kind> "<summary>" [--paths globs] [--tags t]` | New card from template; refuses near-duplicates |
| `mem verify <ID>` | Marks a card re-verified at HEAD |
| `mem check` | Validates cards (fields, size, expiry, dead paths, drift) |
| `check [--full]` | Runs the project's configured checks (`fast` by default, `full` with `--full`); prints only failures |
| `--project <folder> <command>` | Runs a command above for another project (home repo installs) |
| `changed` | Files changed on this branch: merge-base with the base branch plus working tree |
| `deslop status` | `pending`, `in-progress <done dirs>`, or `done <baselineCommit>` |
| `deslop files` | Files to clean now: the next directory during the first pass, or files changed since the baseline afterwards |
| `deslop mark <dir> \| --done` | Records progress: a finished directory, or the whole pass done at HEAD |

## Files in the target project

| Path | Committed | Contents |
|---|---|---|
| `.agent-arche/config.json` | yes | `{ "checks": { "fast": "make lint typecheck", "full": "make ci" }, "baseBranch": "development" }` (detected at install, editable) |
| `.agent-arche/state.json` | yes | `{ "deslop": { "status", "baselineCommit", "doneDirs": [] } }` |
| `memory/manifest.md` | yes | Project overview, at most ~250 tokens |
| `memory/cards/<ID>.md` | yes | One durable fact per card |
| `.agent-arche/handoff.md` | no (gitignored) | Short-lived continuation notes |

`home: true` in the config (set by `install --home`) makes the hooks follow every git project the session
changes. Their messages then name the project and give commands as
`node "<home>/.claude/arche/arche.cjs" --project "<folder>" <command>`. Local state per project and session is in
`<home>/.agent-arche/projects/` and is deleted after 30 days without use.

`runCommandsIn: ["<folder>"]` in the home repo's config or in `~/.agent-arche/config.json` allows the check commands
and the push gate of followed projects in these folders. The same key in a followed project's own config is ignored.
Outside these folders the runtime's Git calls also ignore the project's `core.fsmonitor`, `core.hooksPath`, filters,
external diff and textconv programs, `core.worktree`, submodule changes and lazy fetches. A project whose `.git` points into
another repository that does not know it as a worktree, or whose Git folder or object store contains links, is not
followed, which is said. What stays open: Git commands the agent runs
itself use the project's settings, as they would without agent-arche, and a followed project can still turn its own
second look off with `secondLookLines: 0`.

`reviewBefore: ["text"]` holds back a shell command that contains one of these texts until the second look for the
session's work is done: the other provider's review finished, or the report of the fresh agent was recorded with
`look <tree> <tree> --done`. Commands that only read or print, such as `echo` or `grep` with that text, are never held back.

## Hooks (installed by the hooks scopes)

- SessionStart: two working rules (few full steps; tests and a check against the request), manifest, stale-card count, handoff pointer, one routing line for subagents.
- UserPromptSubmit: up to 3 matching memory summaries, only above a score threshold.
- PreToolUse (shell and edits): in a home repo takes the starting point of each project before its first change. For shell commands: blocks destructive commands and secret reads; blocks `git push` / `gh pr create` until the tree has no uncommitted tracked changes and `check --full` passed on that commit.
- PostToolUse (edits): formats and lints only the edited file when a fast per-file command is configured.
- Stop: runs `check`; on failure the agent must continue. Questions each changed or removed line of an existing test once (test guard), and after a change of `secondLookLines` source lines (default 40, 0 turns it off) asks for a review by a fresh agent, or with `crossReview: true` in the user's `~/.agent-arche/config.json` by the other provider (`look`: Codex for Claude's work, Claude for Codex's), that proves its findings with failing tests, before the one full test run, and, in a change of 200 lines or more, after serious fixes for one smaller look at those fixes (second look), once per request. Reminds once about deslop if changed files are not cleaned, and runs `mem check` if `memory/` changed.
- PreCompact: tells compaction what to keep.

## Subagents (installed by the subagents scope)

| Name | Claude Code | Codex | Use for |
|---|---|---|---|
| `Explore` / `explorer` | haiku, low effort, read-only tools | small fast model, low effort | wide searches, "where is X", reading many files |
| `test-runner` | haiku, low effort | small fast model | running tests or builds and returning only failures |
| `reviewer` | opus, medium effort, read-only | gpt-6.2-sol, medium | diff-review / thermo review in a fresh context |

Skills that delegate say so in one line per platform (`<!-- claude -->` Agent tool with the
subagent name / `<!-- codex -->` spawn the named agent), and always allow doing the work inline when
the subagent is not installed.

## Standard flow after a change

implement → tdd → deslop (`deslop files`) → `check` → thermo-nuclear-code-quality-review (when the
feature is fully built) → diff-review → commit / PR.

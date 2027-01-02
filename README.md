# Agent Arche

A lean harness for **Claude Code** and **Codex**: 33 selectable skills, deterministic hooks, git-reviewed project memory and cheap subagents. One install gives both agents the same workflow.

It is tuned for the **Orca ADE** way of working: many agent sessions running in parallel git worktrees, each one cheap, self-checking and safe to leave alone. Orca owns orchestration; Agent Arche makes every single session fast, token-lean and hard to get wrong. Everything also works outside Orca.

```bash
npx agent-arche install
```

## Design principles

1. **Determinism before judgment.** Anything a tool can decide (lint, types, tests, the CI gate, memory expiry, what still needs cleaning) is a script or a hook, not a prompt. Skills cover only what needs judgment.
2. **Pay for context once.** Session-start text is small and identical across sessions, so the prompt cache holds. Skills load only when used; skills you invoke by hand cost nothing until you call them.
3. **Keep noise out of the main thread.** Wide searches, long test logs and reviews go to cheap subagents that return conclusions, not dumps.
4. **Done means checked.** A session that changed code cannot finish until the project's fast checks pass, and cannot push until the full CI gate passed on that exact commit.

## Install

The CLI asks for the agent, the scope, the project type and stage, then shows the recommended skills. You can toggle any of them.

| Scope | Installs |
|---|---|
| Skills only | Selected skills |
| Skills + hooks | Plus the `arche` runtime, safety and check gates, deslop tracking, concise replies |
| Skills + hooks + memory (recommended) | Plus git-reviewed project memory with automatic recall and expiry |
| Everything + cheap subagents | Plus explorer, `test-runner` and `reviewer` subagents |

```bash
npx agent-arche --platform=claude --skills-memory --yes
npx agent-arche --platform=codex --subagents --project-type=backend --yes
npx agent-arche --platform=claude --skills-only --select-skills=implement,design,git
npx agent-arche update --platform=codex
```

Run it once per agent; a project can have both. `update` removes files from earlier versions (old hooks, the old context compiler, retired skills, Codex orchestration agents) and keeps your own settings and hooks.

### Home repo

If you start every chat in one repo and change other projects from there, install the hooks in that repo:

```bash
npx agent-arche --platform=claude --home --yes
```

The hooks then follow each project the chat changes, worktrees included: test guard, second look and project memory. Projects that are only read are left alone. No files are added to the projects: the state stays in the home repo's `.agent-arche/projects/` (git-ignored), and only the snapshots for the second look are kept as loose objects in the project's own Git store.

A project's own commands never run just because you edited a file in it. Allow the folders you trust, parent folders included, in the home repo's `.agent-arche/config.json` or in `~/.agent-arche/config.json`; a project cannot allow itself:

```json
{ "home": true, "runCommandsIn": ["~/work"] }
```

In allowed projects with their own `.agent-arche/config.json`, the lint, check and push gate commands run as in a normal install, and may write files there. Elsewhere they are skipped, which is said once, and the hooks' own Git calls ignore programs set in that project's Git settings (`core.fsmonitor`, hooks, filters, diff tools).

If agents hand finished work over with a command, list a text from that command (any command that does more than read or print) in the home repo's `.agent-arche/config.json`. The second look then comes before the handover instead of after it:

```json
{ "home": true, "reviewBefore": ["Lane ready"] }
```

## How a session runs

```mermaid
flowchart TB
    S([Session start]) --> SS[SessionStart hook<br/>manifest · stale cards · routing rule]
    SS --> P([Your prompt])
    P --> UP[UserPromptSubmit hook<br/>up to 3 matching memory cards, often none]
    UP --> M{Main agent}
    M -->|skill matches| SK[Load that skill only]
    M -->|wide search / long logs / review| SA[Cheap subagent<br/>returns a summary]
    SA --> M
    SK --> E[Edits]
    E --> PE[PostToolUse hook<br/>lint the edited file, if configured]
    PE --> M
    M -->|shell command| PT[PreToolUse hook<br/>destructive commands · .env reads · push gate]
    M -->|edit, before it runs| PH[PreToolUse hook<br/>home repo: start following the project]
    M --> ST{Stop hook}
    ST -->|session changed code| CK[arche check<br/>fast lint + types]
    CK -->|fail| M
    CK -->|pass| DS{changed files<br/>deslopped?}
    DS -->|no: remind once| M
    DS -->|yes| D([Done])
    ST -->|nothing changed| D
```

## Standard flow for a change

```mermaid
flowchart LR
    I[implement] --> T[tdd] --> DS[deslop<br/>changed files] --> C[arche check] --> TH[thermo-nuclear<br/>quality review<br/>once the feature is built] --> DR[diff-review] --> PR[commit / PR<br/>push gate: check --full]
```

## Skills

Automatic skills load when their description matches the task. Manual skills run only when you invoke them (`/name` in Claude Code, `$name` in Codex), so their descriptions take no context until then.

| Area | Automatic | Manual |
|---|---|---|
| Build | `implement`, `tdd`, `diagnosing-bugs`, `deslop`, `blast-radius`, `correct` | |
| Review | `diff-review`, `thermo-nuclear-code-quality-review`, `security-audit` | |
| Planning | `domain-modeling` | `wayfinder`, `grilling`, `to-spec`, `to-tickets`, `reframe`, `figure-it-out`, `how` |
| Architecture | `codebase-design` | `improve-codebase-architecture` |
| Design | `design`, `motion`, `design-review` | `ui-workbench`, `taste` |
| Writing and setup | `writing` | `project-startup`, `migrate-oxlint-config`, `automate-me` |
| Domain | `postgres-patterns`, `seo` | |
| Delivery | `git`, `karpathy-guidelines` | `handoff` |

Every project is recommended the build, review, delivery and writing core; frontend projects add the design set; greenfield projects add `project-startup` and the planning set.

**Deslop runs once per project, then only on what changed.** The first pass cleans the repo one directory at a time and records progress in `.agent-arche/state.json`, so it can stop and resume. After that, `arche deslop files` lists only files changed since the last clean, and the Stop hook reminds the agent once per session when changed files were not cleaned.

## The `arche` runtime

One Node script with no dependencies, installed as `.claude/arche/arche.cjs` or `.codex/arche/arche.cjs`. The hooks call it; skills and you can too.

| Command | Does |
|---|---|
| `mem query "<task>"` / `mem show <ID>` | Find and read memory cards |
| `mem add <kind> "<summary>" --paths <globs>` | New card (`decision`, `constraint`, `pattern`, `gotcha`); near-duplicates are refused |
| `mem verify <ID>` / `mem check` | Re-verify a card; validate size, expiry, dead paths and drift |
| `check [--full]` | Run the project's checks and print only failures; results are cached per working tree |
| `deslop status \| files \| mark` | Deslop progress |
| `changed` | Files changed on this branch |

Checks are detected from your Makefile (`ci-fast`, else `lint` + `typecheck`; `ci` for the full gate; `lint-file` for per-edit linting). Override them in `.agent-arche/config.json`:

```json
{ "baseBranch": "development", "checks": { "fast": "make lint typecheck", "full": "make ci", "file": "make lint-file FILE={file}" } }
```

## Memory

```mermaid
flowchart LR
    MF[memory/manifest.md<br/>≤1200 chars] -->|every session| SS[SessionStart]
    CARDS[memory/cards/*.md<br/>OKF, ≤300 current] -->|BM25 + path match| UP[UserPromptSubmit<br/>≤3 one-line hits]
    CARDS -->|on demand| Q[mem query / show]
    GIT[(git history)] -->|code under paths changed| X[card shown as UNVERIFIED]
    T[stale_after date] -->|after 90 days| X
```

- Cards follow the [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF 0.3), an open standard, so other tools can read and write them. `mem migrate` converts older cards.
- Plain markdown in git, reviewed like code. No vector database, no service, no network.
- Session start loads only the manifest. Cards arrive one line at a time, only when a prompt clearly matches them.
- Cards expire after 90 days or when the code they describe changes; expired cards show as UNVERIFIED until someone re-checks them.
- The write gate is enforced, not suggested: size limits, at most 300 current cards, duplicate detection.
- Claude's per-user auto memory is off for the project, so both agents read the same reviewed memory.

Details: [docs/MEMORY.md](docs/MEMORY.md).

## What each platform gets

| | Claude Code | Codex |
|---|---|---|
| Skills | `.claude/skills/` | `.agents/skills/` (+ `agents/openai.yaml`) |
| Hooks | `.claude/settings.json` (merged; your hooks kept) | `.codex/hooks.json` (approve with `/hooks`) |
| Runtime | `.claude/arche/arche.cjs` | `.codex/arche/arche.cjs` |
| Concise replies | `Concise` output style | managed block in `AGENTS.md`, `model_verbosity = "low"` |
| Compaction | at 50% of the context window | at 50% (`model_post_turn_compact_threshold_percent`) |
| Explorer | `Explore` (replaces the built-in) on haiku, low effort | `explorer` on gpt-6.1-terra, low effort |
| Test runner | `test-runner` on haiku | `test-runner` on gpt-6.1-terra |
| Reviewer | `reviewer` on opus, medium effort | `reviewer` on gpt-6.2-sol, medium effort |

Codex notes: trust the project and approve the hooks with `/hooks` (Codex asks again after every hook change), and start Codex from the repo root.

## Speed and tokens

What the harness does:

- **Cache-friendly by construction:** fixed session-start text, no per-prompt rule injection, an output style instead of prompt rules.
- **Fewer, fuller steps:** every step re-sends the conversation, so each session is told to group searches, reads and edits, and to run the checks once at the end.
- **Less re-reading:** subagents absorb wide searches and long logs; tool and MCP output is capped; compaction keeps decisions and failures and drops re-readable content.
- **No wasted gates:** checks are cached per working tree, skipped for sessions that changed nothing, and capped at three blocks.
- **Less rework:** the Stop and push gates catch failures before a reviewer does.
- **Done means done:** before a session may finish, edits to existing tests have to be justified, and after a larger change a fresh agent that has not seen the work reviews it. It goes through your request and writes a failing test for every problem; the tests stay in your project once the problem is fixed. To have the other provider do it (Codex `gpt-6.2-sol` checks what Claude wrote, Claude Opus checks what Codex wrote), set `"crossReview": true` in `~/.agent-arche/config.json`. Only you can turn it on; a project can only turn it off, with `"crossReview": false` in its `.agent-arche/config.json`. It sends your request and code to both providers, and needs `codex` and `claude` installed and signed in; when the other one cannot review, a fresh agent of the same provider does, and you are told. Your full test suites run once, at the end. In a change of 200 lines or more, serious fixes get one more, smaller look. Expect this to cost more and take longer than a session without it. Set `"secondLookLines": 0` in `.agent-arche/config.json` to turn the second look off.

## Test it on your own code

`agent-arche bench` turns commits from your repo into tasks, then lets plain Claude and Claude with agent-arche build each one. The tests from the real commit decide whether the work is right, and neither version ever sees them.

```bash
npx agent-arche bench find             # commits with enough code and tests
npx agent-arche bench add <commit>     # checks the commit, creates a request file
npx agent-arche bench run --tries=2    # both versions, same model and tools
npx agent-arche bench report
```

- The first command that needs it creates `.agent-arche/bench/config.json`. Set `setup` (install dependencies), `test` (a list with the program and its arguments; `{file}` is one test file) and `check` (lint and types) for your project. `allow` lists the shell programs a session may use.
- `add` keeps a commit only if its tests fail on the code before it and pass on the code after it.
- You write the request. Name every export, route and message the tests rely on; otherwise a good solution fails for using another name.
- Each session gets a copy of the code without your git history, so the real solution is not in reach. It ignores your personal Claude settings and instructions. On Windows, Claude Code needs Git Bash for this.
- The agent-arche side keeps the project memory and `.agent-arche/config.json` of that time. Other skills and agents in the repo are left out on both sides.
- Every session uses your Claude plan or API credit, at most `maxUsd` each. Finished sessions are kept, so an interrupted run continues where it stopped. The finished copies stay in your temp folder so you can read them; `results.jsonl` names each one.
- Hidden tests miss bugs they do not cover. Read the finished work too; the report says when there are too few tasks to conclude anything.

## Repository layout

```text
skills/            single source for every skill (see skills/README.md)
claude/            generated Claude skills + settings.json, agents/, output-styles/
codex/             generated Codex skills + config.toml, hooks.json, agents/
runtime/arche.cjs  the runtime both platforms install
memory/            memory template (manifest + cards)
project/           .agent-arche/ template (config, gitignore)
bin/               installer CLI and the bench command
scripts/           build-skills.mjs (generates claude/skills and codex/skills)
test/              runtime, installer and bench tests
docs/              architecture, memory, harness contract
```

## Develop

```bash
make skills   # regenerate claude/skills and codex/skills after editing skills/
make ci       # typecheck, skill drift check, tests, build: what CI runs
```

Everything runs in a Node container. Edit skills only in `skills/`; CI fails if the generated copies drift.

## Credits

Agent Arche is an original integration. Many skills are adapted, merged and rewritten from the projects below; each skill's `## Credits` section names the exact source path and commit. License texts: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

| Source | Used for | License |
|---|---|---|
| [cursor/plugins: pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan | `tdd`, `blast-radius`, `correct`, `writing` (unslop + technical-writing), `reframe` (+ in-your-own-words), `figure-it-out` (+ show-me-your-work), `how`, `automate-me`, the `deslop` comment pass (no-comments), the `diff-review` proof rule (interrogate) | MIT |
| [cursor/plugins: cursor-team-kit, thermos](https://github.com/cursor/plugins) by Cursor | `deslop`, `thermo-nuclear-code-quality-review`, `diff-review` devex and feature-leak checks | MIT |
| [mattpocock/skills](https://github.com/mattpocock/skills) | `tdd`, `diagnosing-bugs`, `handoff`, `grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `codebase-design`, `improve-codebase-architecture`, `project-startup` templates, `wayfinder` (original, via Akindu23's modified version) | MIT |
| [Akindu23/my-agent-skills](https://github.com/Akindu23/my-agent-skills) | `wayfinder` (a modified version of mattpocock's wayfinder), `postgres-patterns` | pending |
| [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | `design`, `motion`, `design-review`, `ui-workbench`, `taste` | MIT |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | `motion`, `design`, `design-review`, `ui-workbench`, `taste` | MIT |
| [ibelick/skills](https://github.com/ibelick/skills) | `taste` (extract-taste) | MIT |
| [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | `karpathy-guidelines` | MIT |
| [cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config) | `migrate-oxlint-config` | Apache-2.0 |
| [supabase/agent-skills](https://github.com/supabase/agent-skills) | `postgres-patterns` | MIT |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | installer skill selector | MIT |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable), [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), [cyxzdev/Uncodixfy](https://github.com/cyxzdev/Uncodixfy) | inspiration for the design direction and style references carried over from earlier versions | see upstream |
| [poteto on concrete agent techniques](https://x.com/poteto/status/2130046873268334977) | the determinism-first design | n/a |
| [Clack](https://github.com/bombshell-dev/clack), [picocolors](https://github.com/alexeyraspopov/picocolors) | CLI prompts and colors | MIT |

Agent Arche itself is MIT licensed.

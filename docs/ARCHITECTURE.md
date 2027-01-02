# Architecture

Agent Arche splits work between deterministic code and model judgment. Code handles everything a
tool can decide; skills handle the rest.

```mermaid
flowchart TB
    subgraph Install
      CLI[npx agent-arche] --> SK[skills]
      CLI --> RT[arche runtime]
      CLI --> CFG[settings.json / config.toml + hooks]
      CLI --> MEM[memory/]
      CLI --> AG[subagents]
    end
    subgraph Session
      H[hooks] -->|call| RT
      RT --> MEM
      RT --> ST[.agent-arche/state.json + local.json]
      M[main agent] --> SK
      M --> AG
    end
```

## Pieces

| Piece | Where | Role |
|---|---|---|
| Skill source | `skills/<name>/` | Single source; `scripts/build-skills.mjs` generates `claude/skills/` and `codex/skills/` |
| Runtime | `runtime/arche.cjs` | Memory, checks, deslop state, every hook handler. Node built-ins only |
| Claude config | `claude/settings.json`, `agents/`, `output-styles/` | Hooks, Concise style, 50% auto-compact, subagents |
| Codex config | `codex/config.toml`, `hooks.json`, `agents/` | Lean defaults, hooks, subagents |
| Project state | `.agent-arche/config.json` (committed), `state.json` (committed), `local.json` (ignored) | Check commands, deslop progress, per-worktree caches |
| Memory | `memory/manifest.md`, `memory/cards/` | See [MEMORY.md](MEMORY.md) |

## Hooks

| Event | Claude Code | Codex | Does |
|---|---|---|---|
| SessionStart | yes | yes | Two working rules (few full steps; tests and a check against the request), routing line, check reminder, manifest, stale-card count, handoff pointer |
| UserPromptSubmit | yes | yes | Up to 3 memory summaries, only on a clear match |
| PreToolUse (shell, edits) | yes | yes | Shell: blocks destructive commands and `.env` reads; push gate; handover wait. Shell and edits in a home repo: takes the starting point of a project before its first change |
| PostToolUse (edits) | yes | yes (`apply_patch`) | Per-file lint when `checks.file` is set |
| Stop | yes | yes | Fast checks (cached), test guard, second look, memory check, one deslop reminder |
| PreCompact | yes | yes | What compaction must keep |

Design rules for hooks:

- Claude hooks start `node` directly (`command` plus `args`), never through a shell: without Git Bash,
  Windows runs shell hooks in PowerShell, where `$CLAUDE_PROJECT_DIR` is empty.
- Every hook is one Node process; the runtime exits early when a hook has nothing to do.
- Rules that must always apply go in the SessionStart text. Agents rarely open a skill for a plainly
  worded request, so a skill alone does not enforce anything.
- SessionStart output depends only on files in the repo, so it is identical across sessions and the
  prompt cache holds.
- The Stop gate runs only for sessions that changed the tree, caches results by a hash of HEAD plus
  the working-tree diff, does not repeat a failure when nothing changed since, and gives up after
  three blocks so a pre-existing failure cannot trap a session.
- The test guard and the second look only ask; they never block for good. Both compare with the commit the
  session started on, and leave out edits that were there before it.
- The safety hook fails closed: a crash denies the command. The other hooks fail open.

## Subagents

Read-only helpers that keep noisy output out of the main context. Implementation always stays in the
main thread; Orca handles parallel implementation across worktrees.

| Role | Claude Code | Codex |
|---|---|---|
| Wide search | `Explore` (overrides the built-in, haiku, low effort) | `explorer` (gpt-6.1-terra, low) |
| Long test/build output | `test-runner` (haiku, low) | `test-runner` (gpt-6.1-terra, low) |
| Fresh-context review | `reviewer` (opus, medium) | `reviewer` (gpt-6.2-sol, medium) |

Codex does not delegate unless told to, so the routing line is part of SessionStart and the managed
`AGENTS.md` block. Codex subagents inherit the parent's sandbox: read-only is enforced by instructions.

## Scopes

```text
skills         selected skills + metadata
skills-hooks   + runtime, hooks, Concise replies, .agent-arche/
skills-memory  + memory/
subagents      + subagents
```

## Contract for skills

[HARNESS-CONTRACT.md](HARNESS-CONTRACT.md) lists what a skill may rely on. Skills always work without
the runtime; they fall back to plain git commands.

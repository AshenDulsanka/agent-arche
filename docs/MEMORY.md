# Memory

## Why this design

Research for 1.5 compared native agent memory, MCP knowledge graphs, Graphiti/Mem0-style services,
vector retrieval and repo maps. For coding agents, plain keyword search over small structured notes
matched or beat embeddings at a fraction of the cost, and it needs no service, model or network.
The weak points of note-based memory are staleness and bloat, so 1.5 enforces both in code.

## Layout

| File | Loaded | Limit |
|---|---|---|
| `memory/manifest.md` | Every session start | 1200 characters |
| `memory/cards/**/<ID>.md` | One line per match on a prompt; full card on demand | 300 current cards, 160-char description, 40-line body |
| `.agent-arche/handoff.md` | Pointer only, when under 7 days old | Gitignored |

Cards are concepts in the Open Knowledge Format (OKF 0.3), and `memory/` is the bundle. OKF defines
the file format only; search, expiry and the write gate below are ours. Fields that OKF does not
define start with `x-`, which its future versions will not use.

```yaml
type: Decision                     # Decision | Constraint | Pattern | Gotcha; the only required field
description: "Public sessions use opaque server-side tokens."
tags: ["auth", "session"]
status: stable                     # draft | stable | deprecated
generated: { by: "agent-arche/claude", at: "2027-01-01T09:00:00Z" }
verified: { by: "agent-arche/claude", at: "2027-01-08T09:00:00Z" }   # added by mem verify
stale_after: "2027-04-08"
x-paths: ["src/auth/**"]
x-verified-commit: "abc1234"
```

The card ID is the file name, unless the card has its own `id` field. Cards may sit in folders per area. Cards that other OKF tools wrote work
as they are; unknown types and fields are kept. Deprecated cards and cards with an unknown status are
never offered.

## Retrieval

`arche mem query` and the UserPromptSubmit hook rank current cards with BM25 over description (weighted
3×), tags and `x-paths` (2×) and body, with light stemming. A card whose `x-paths` match a file named in
the prompt gets a fixed boost. The hook injects at most three `ID description` lines, and only when a
card matches on a path or on at least two terms covering a third of its description. Usually it injects
nothing.

## Staleness

- `stale_after` defaults to 90 days. Past it, the card shows as `[UNVERIFIED: review due]`.
- `mem check` diffs `x-verified-commit..HEAD` for each card's `x-paths`; changed code marks the card
  `[UNVERIFIED: code changed since verified]`.
- `mem verify <ID>` moves `x-verified-commit` to HEAD, resets `stale_after` and records `verified`.
- `mem check` fails on missing fields, oversized manifest or cards, duplicate ids, more than 300
  current cards, and `x-paths` that match no tracked file. The Stop hook runs it when `memory/` changed.

## Write gate

Write a card only for a decision, constraint, reusable pattern or recurring gotcha the code does not
show. `mem add` refuses near-duplicates of a current card (update that card instead) and refuses new
cards past the limit (retire or delete first).

## Upgrading

Cards from before 1.6 still work. `arche mem migrate` rewrites them as OKF and keeps their text and any
extra fields as written. A card it cannot carry over completely stays untouched, and it says which field.

### From 1.4 or earlier

Pre-1.5 vault folders (`decisions/`, `patterns/`, `learnings/`, `features/`) are not read. Run
`arche mem migrate` to move their cards into `memory/cards/`, then `arche mem check`. `sessions/`,
`reviews/` and `_MOC.md` are no longer used; git history and PRs cover them.

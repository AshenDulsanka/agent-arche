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
| `memory/cards/<ID>.md` | One line per match on a prompt; full card on demand | 60 active cards, 160-char summary, 40-line body |
| `.agent-arche/handoff.md` | Pointer only, when under 7 days old | Gitignored |

Card frontmatter:

```yaml
id: DEC-014
kind: decision          # decision | constraint | pattern | gotcha
status: active          # active | superseded
summary: Public sessions use opaque server-side tokens.
paths: [src/auth/**]
tags: [auth, session]
verified_commit: abc1234
review_after: 2027-03-08
supersedes: []
```

## Retrieval

`arche mem query` and the UserPromptSubmit hook rank active cards with BM25 over summary (weighted
3×), tags and paths (2×) and body, with light stemming. A card whose `paths` match a file named in
the prompt gets a fixed boost. The hook injects at most three `ID summary` lines, and only when a
card matches on a path or on at least two terms covering a third of its summary. Usually it injects
nothing.

## Staleness

- `review_after` defaults to 90 days. Past it, the card shows as `[UNVERIFIED: review due]`.
- `mem check` diffs `verified_commit..HEAD` for each card's `paths`; changed code marks the card
  `[UNVERIFIED: code changed since verified]`.
- `mem verify <ID>` moves `verified_commit` to HEAD and resets `review_after`.
- `mem check` fails on missing fields, oversized manifest or cards, duplicate ids, more than 60
  active cards, and `paths` that match no tracked file. The Stop hook runs it when `memory/` changed.

## Write gate

Write a card only for a decision, constraint, reusable pattern or recurring gotcha the code does not
show. `mem add` refuses near-duplicates of an active card (update that card instead) and refuses new
cards past the limit (supersede or delete first).

## Upgrading from 1.4 or earlier

Pre-1.5 vault folders (`decisions/`, `patterns/`, `learnings/`, `features/`) are not read. Run
`arche mem migrate` to move their cards into `memory/cards/`, then `arche mem check`. `sessions/`,
`reviews/` and `_MOC.md` are no longer used; git history and PRs cover them.

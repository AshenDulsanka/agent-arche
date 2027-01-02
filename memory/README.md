# Memory

Durable project knowledge for coding agents, reviewed in git like code. The cards follow the
[Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF 0.3),
so any tool that reads OKF can read them.

- `manifest.md`: loaded at every session start. At most 1200 characters.
- `cards/**/<name>.md`: one durable fact each, in folders per area if you like. Found by keyword
  search (`mem query`) and offered automatically when a prompt matches. Never loaded in bulk.

Write a card only for a decision, constraint, reusable pattern or recurring gotcha that the code
does not make obvious. Never for routine fixes, things visible in source, or finished work already
in a commit or PR.

```sh
node .claude/arche/arche.cjs mem add decision "Sessions use opaque server-side tokens" --paths "src/auth/**" --tags auth
node .claude/arche/arche.cjs mem query "change session expiry"
node .claude/arche/arche.cjs mem verify DEC-001     # after re-checking a card
node .claude/arche/arche.cjs mem check              # size, expiry, dead paths, drift
node .claude/arche/arche.cjs mem migrate            # rewrite cards from before 1.6 as OKF
```

(Codex: `.codex/arche/arche.cjs`.)

Body: why and evidence, at most 40 lines. A card shows as UNVERIFIED after `stale_after` (90 days) or
when code under `x-paths` changes after `x-verified-commit`, until `mem verify`. To retire a card, set
`status: deprecated` and, if another replaces it, `superseded_by: /cards/<name>.md`. At most 300
current cards: retire or delete before adding more.

# Memory

Durable project knowledge for coding agents, reviewed in git like code.

- `manifest.md`: loaded at every session start. At most 1200 characters.
- `cards/<ID>.md`: one durable fact each. Found by keyword search (`mem query`) and offered
  automatically when a prompt matches. Never loaded in bulk.

Write a card only for a decision, constraint, reusable pattern or recurring gotcha that the code
does not make obvious. Never for routine fixes, things visible in source, or finished work already
in a commit or PR.

```sh
node .claude/arche/arche.cjs mem add decision "Sessions use opaque server-side tokens" --paths "src/auth/**" --tags auth
node .claude/arche/arche.cjs mem query "change session expiry"
node .claude/arche/arche.cjs mem verify DEC-001     # after re-checking a card
node .claude/arche/arche.cjs mem check              # size, expiry, dead paths, drift
```

(Codex: `.codex/arche/arche.cjs`.)

Card frontmatter: `id, kind (decision|constraint|pattern|gotcha), status (active|superseded),
summary (<=160 chars), paths [globs], tags [..], verified_commit, review_after, supersedes [..]`.
Body: why and evidence, at most 40 lines. Cards expire at `review_after` (90 days) or when code
under `paths` changes after `verified_commit`; expired cards show as UNVERIFIED until re-verified.
At most 60 active cards: supersede or delete before adding more.

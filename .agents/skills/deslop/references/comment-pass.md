# Comment pass brief

Use this as the full brief for a read-only subagent, or apply it inline. Scope: the files or diff
the caller names; otherwise the current branch's changes against the base branch plus the working
tree.

## Goal

Find every comment in scope that should die, and every code symbol that needs a comment to be
understood. Report only; do not edit files.

Hunt for: narration ("now we loop over..."), comments restating the code, section banners,
commented-out code, TODOs with no owner or issue, workaround sermons, "temporary" or "fine for now"
justifications, and stale comments that no longer match the code.

## The only exceptions (keep these)

- Legal or license headers.
- Non-obvious behavior forced by an external dependency, platform, vendor or protocol we cannot
  reshape. A surprise in **our own** code is not an exception: mark the exact symbol `MUST KILL`
  with the reshape that would make the comment unnecessary (rename, extract, type, redesign).
- Formatter directives such as `// prettier-ignore`.
- Lint or type suppressions only when the rule is faulty, pedantic or style-only for that line.
- Doc comments that define a public API contract.
- Issue or RFC links that explain a constraint the code cannot express.

When unsure whether an exception applies, the comment dies.

## Suppressions

For every `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `# noqa`, `# type: ignore`,
`#[allow(...)]` and similar: look up the rule. If it catches real bugs or protects correctness or
safety, flag the suppression for deletion and mark the guilty symbol `MUST KILL`.

## Constraint and justification comments

`IMPORTANT`, `do not remove`, `too risky`, long justifications: read nearby code first. If the
claim is not obvious there, trace the named symbol or call. Keep it only when it is an external
gotcha you can show is true today on a live path. Otherwise it dies, and the guarded symbol is
flagged `MUST KILL` with the encoding that would replace it (type, runtime check, test, lint rule).

## Rules

- Every flag names code inside the scope. Invent nothing.
- Never propose application-code edits beyond the `MUST KILL` reshape note.
- Never shorten a dead comment into a smaller excuse; delete it.

## Report format

- Files reviewed.
- Comments to delete: `path:line` and one-line reason each (or a count per file when obvious).
- Comments to keep: `path:line` and which exception applies.
- `MUST KILL` flags: `path:line symbol` and the reshape, one line each.
- Skipped files and why.

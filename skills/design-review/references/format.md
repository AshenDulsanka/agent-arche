# Report format

One report per review. Screen and flow reviews use sections 1-4; diff mode adds the scope block,
a `Status` column and the pre-existing section.

## 1. Scope and coverage

State the exact scope, stack and styling conventions, the project documents found in recon
(`DESIGN.md`, `taste/`, `{{AGENT_FILE}}`, design-system docs, Storybook, ADRs) and any review
boundary. Then coverage:

| Domain | Evidence inspected | Result |
| --- | --- | --- |
| Accessibility | Files, components, states or checks | Findings count, including any the cap excluded, or `Clear` |

Include every domain in the review order. `Clear` means inspected with no actionable finding.
`Not reviewed` must say why: the domain rules were not installed, no evidence in scope, or no
browser for a runtime-only question.

## 2. Findings

One table, ordered by severity, then by reach:

| Severity | Domain | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- |
| HIGH | Accessibility | `src/Dialog.tsx:42` | `<button><XIcon /></button>` | Add `aria-label="Close"` and hide the icon from the accessibility tree | The icon-only control has no accessible name |

- **Severity** from the shared scale in `SKILL.md` and `references/severity.md`.
- **Location** is `path/to/file:line`, or the exact screen and component when there is no source.
- **Before** and **After** each in their own cell; never a "Before:/After:" list.
- **Why** names the violated rule and its user impact.

When the cap excluded findings, say how many under the table. With no findings, omit the table and
state "No actionable interface findings."

## 3. Verification

Each check or interaction, the exact command or steps, and the observed result. Separate checks
that passed from checks marked **Not verified**.

## 4. Verdict

- `Block`: one or more `HIGH` findings remain. Do not ship until they are fixed.
- `Approve`: no `HIGH` findings remain. `MEDIUM` and `LOW` stay in the table as work to do.

`Approve` covers only the domains the coverage table shows as inspected. Name every `Not reviewed`
domain in the verdict line.

## Diff mode additions

Open with the scope block, before coverage:

| Field | Value |
| --- | --- |
| Target | `branch`, `working`, `staged`, `pr 482` or the range as entered |
| Base ref | `origin/development` at `a1b2c3d` |
| Head ref | `refs/remotes/pr/482` at `e4f5g6h` |
| Commits | 7 committed, 2 files uncommitted |
| Files in scope | 12 after exclusions |
| Excluded | `pnpm-lock.yaml`, `src/__snapshots__/` |
| Surfaces expanded | `CheckoutPage`, `SettingsPanel`; 3 further `Button` consumers not expanded |

A domain with no evidence in the change is `Not reviewed: no evidence in the change scope`, a
coverage statement rather than a gap.

Findings get a `Status` column (`Introduced`, `Regression`, `Pre-existing`):

| Severity | Domain | Status | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- | --- |
| HIGH | Accessibility | Regression | `src/Dialog.tsx:42` | `aria-label="Close"` removed in this change | Restore it on the icon-only control | The close control had an accessible name before this change and no longer does |

The cap and the verdict cover `Introduced` and `Regression` only, so a change whose only findings
are `Pre-existing` is `Approve`. With none, state "No actionable interface findings in this change."

Then `Pre-existing` findings, at most three, highest severity first, stated plainly as not this
change's responsibility, with how many more exist. Omit when there are none.

| Severity | Domain | Location | Issue |
| --- | --- | --- | --- |
| MEDIUM | Typography | `src/Toolbar.tsx:7` | Numeric badges use proportional figures; predates this change |

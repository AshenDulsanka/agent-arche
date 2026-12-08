---
name: tdd
description: Test-first red-green loop for behavior changes and bug fixes. Use when the user asks for TDD or a regression test, when implement finds a public seam worth testing, or when diagnosing-bugs has a reproducible failure. Skip docs, config-only and generated changes.
---

# Test-Driven Development

Two modes share one loop: **bug fix** (regression test first) and **feature work** (vertical
red → green slices at agreed seams). The rules below apply on every cycle.

## Critical rules

- **Red before green.** Write the failing test, run it, see it fail for the intended reason, then
  write only enough code to pass.
- **Prefer no new test over a bad test.** A bad test mostly tests mocks, encodes current
  implementation details, depends on timing or unrelated global state, or needs expensive
  infrastructure for a small fix.
- **Never change a test to match a wrong implementation.** Do not weaken existing assertions
  unless the expected behavior genuinely changed and you can say why.
- **Expected values come from an independent source**: a known-good literal, a worked example, the
  spec. Never recompute them the way the code does.

Run tests in the project's dev container or via a make target, never with host `npm`/`npx`.
<!-- claude -->
When the `test-runner` subagent is installed, use the Agent tool with `test-runner` for long or
noisy test runs so only failures come back; otherwise run them yourself.
<!-- /claude -->
<!-- codex -->
When the `test-runner` agent is installed, spawn it for long or noisy test runs so only failures
come back; otherwise run them yourself.
<!-- /codex -->

## Bug fix mode

1. **Understand the bug.** Intended behavior, current behavior, affected path, smallest observable
   reproduction.
2. **Pick the narrowest executable check.** Prefer the closest unit, component or integration test
   already used for that code path. Do not build a harness from scratch just to satisfy the loop.
3. **Write the failing test first.** The smallest focused test that would have caught the bug,
   encoding intended behavior.
4. **Run it before fixing.** Confirm it fails for the intended reason. If it passes or fails for an
   unrelated reason, fix the test or reproduction before touching production code.
5. **Fix** with the smallest production change that preserves nearby contracts.
6. **Rerun** the regression test and nearby tests.

**When a failing test is impractical** (broad harness setup, brittle mocks, slow end-to-end
infrastructure, production-only state, vague reproduction, large unrelated fixture churn): skip the
new test and use the closest executable check instead: a targeted script, a reproduction command,
browser automation, a snapshot comparison, a log assertion.

Flaky bug: make the test deterministic where possible and say which signal it locks down. If the
bug exposes a class of failures, land the focused regression first, then consider sibling coverage.

## Feature mode

### Seams: where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without
reaching inside. Tests live at seams, never against internals.

**Test only at agreed seams.** Before writing any test, list the seams under test and confirm them
with the user. Give each seam one line on what it **catches** and what it **misses**, e.g.
`checkout() — catches: pricing, stock, payment errors; misses: email rendering`. No test is written
at an unconfirmed seam. Agreeing seams up front puts testing effort on critical paths and complex
logic instead of every edge case.

When the interface itself is in question (module depth, where the seam belongs, what it exposes),
read `{{SKILLS_DIR}}/codebase-design/SKILL.md` if it is installed, for the shared vocabulary.

Read `GLOSSARY.md` (if it exists) so test names match the project's domain language, and respect
ADRs in the area you touch.

### Loop

- **One slice at a time.** One seam, one test, one minimal implementation per cycle. Each test is a
  tracer bullet that responds to what the last cycle taught you.
- **No speculative code.** Don't anticipate future tests or add features nobody asked for.
- **Refactoring is not part of the loop.** It belongs to deslop and review after the feature works.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies
  through a side channel (querying the database instead of using the interface). The tell: it breaks
  on a refactor that did not change behavior.
- **Tautological**: the assertion recomputes the expected value the way the code does
  (`expect(add(a, b)).toBe(a + b)`, a hand-derived snapshot built the same way, a constant asserted
  equal to itself). It passes by construction and can never disagree with the code.
- **Horizontal slicing**: all tests first, then all implementation. Bulk tests verify imagined
  behavior and lock in test structure before you understand the implementation.

Before finishing, reread each new test and ask: could this fail if the behavior broke? If not, it
is tautological or implementation-coupled; fix or delete it.

## References

- `references/tests.md`: good and bad test examples. Read when writing the first test at a seam.
- `references/mocking.md`: mock only at system boundaries; designing for mockability. Read before
  adding any mock.

## Report

- The failing-before test (or executable check) and the failure it produced.
- The passing-after run and nearby validation.
- If failing-before evidence was not possible, why, and which check you used instead.

## Credits

Adapted from cursor/plugins (pstack/skills/tdd) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan; and mattpocock/skills (skills/engineering/tdd) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

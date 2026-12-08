---
name: karpathy-guidelines
description: Guardrails against common LLM coding mistakes. Surface assumptions, keep it simple, make surgical changes, define verifiable success. Use when writing, reviewing or refactoring code.
---

# Karpathy Guidelines

Behavioral guardrails derived from Andrej Karpathy's observations on LLM coding pitfalls.

**Tradeoff:** these bias toward caution over speed. For trivial tasks (typo fixes, obvious
one-liners), use judgment; not every change needs the full rigor.

## 1. Think before coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If several interpretations exist, present them; don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what is confusing. Ask.

## 2. Simplicity first

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask: "Would a senior engineer call this overcomplicated?" If yes, simplify.

## 3. Surgical changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it; don't delete it.

When your changes create orphans:
- Remove imports, variables and functions that your changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: every changed line traces directly to the user's request.

## 4. Goal-driven execution

**Define success criteria. Loop until verified.**

Turn tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop on your own. Weak ones ("make it work") need constant
clarification.

## Credits

Adapted from multica-ai/andrej-karpathy-skills (skills/karpathy-guidelines) at 2c606141936f1eeef17fa3043a72095b4765b9c2, MIT, © forrestchang.

# Design It Twice

When the user wants to explore alternative interfaces for a chosen deepening candidate, use this parallel subagent pattern. Based on "Design It Twice" (Ousterhout): your first idea is unlikely to be the best.

Uses the vocabulary in [SKILL.md](../SKILL.md): **module**, **interface**, **seam**, **adapter**, **leverage**.

## Process

### 1. Frame the problem space

Before spawning subagents, write a user-facing explanation of the problem space for the chosen candidate:

- The constraints any new interface would need to satisfy
- The dependencies it would rely on, and which category they fall into (see [DEEPENING.md](DEEPENING.md))
- A rough illustrative code sketch to ground the constraints: not a proposal, just a way to make the constraints concrete

Show this to the user, then immediately proceed to Step 2. The user reads and thinks while the subagents work.

### 2. Spawn subagents

Spawn 3 (or 4) subagents in parallel, each with a **fresh context** (not a fork of this conversation), so no variant is anchored on your first idea or on the others. Each must produce a **radically different** interface for the deepened module.
<!-- claude -->
Use the Agent tool with `subagent_type: "general-purpose"`, one call per variant in a single message, and tell each "read only; do not edit files".
<!-- /claude -->
<!-- codex -->
Spawn one default agent per variant (not `explorer`: design needs the stronger model), and tell each "read only; do not edit files".
<!-- /codex -->
If subagents are unavailable, write the variants one after another yourself, finishing each before starting the next.

Give each subagent only a separate technical brief (file paths, coupling details, dependency category from [DEEPENING.md](DEEPENING.md), what sits behind the seam), never the conversation. The brief is independent of the user-facing explanation in Step 1. Give each a different design constraint:

- Agent 1: "Minimize the interface: aim for 1–3 entry points max. Maximise leverage per entry point."
- Agent 2: "Maximise flexibility: support many use cases and extension."
- Agent 3: "Optimise for the most common caller: make the default case trivial."
- Agent 4 (if applicable): "Design around ports & adapters for cross-seam dependencies."

Include both [SKILL.md](../SKILL.md) vocabulary and `GLOSSARY.md` vocabulary in the brief so each subagent names things consistently with the architecture language and the project's domain language.

Each subagent outputs:

1. Interface (types, methods, params, plus invariants, ordering, error modes)
2. Usage example showing how callers use it
3. What the implementation hides behind the seam
4. Dependency strategy and adapters (see [DEEPENING.md](DEEPENING.md))
5. Trade-offs: where leverage is high, where it's thin

### 3. Present and compare

Present designs sequentially so the user can absorb each one, then compare them in prose. Contrast by **depth** (leverage at the interface), **locality** (where change concentrates), and **seam placement**.

After comparing, give your own recommendation: which design you think is strongest and why. If elements from different designs would combine well, propose a hybrid. Be opinionated: the user wants a strong read, not a menu.

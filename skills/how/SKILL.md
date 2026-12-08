---
name: how
description: Explain how a part of the codebase works (architecture, runtime flow, ownership, where new code should live) as a senior engineer's mental model. Use when the user says how, asks how X works, or wants a walkthrough before changing something.
argument-hint: "[subsystem, feature or question]"
manual: true
short-description: Explain how a part of the codebase works
---

# How

Answer "how does X work?" and "where should this live?" by exploring the codebase. Read-only: never edit files.

If the scope is ambiguous, state your interpretation in one line and explore; the user can redirect.

## 1. Explain

Hand the whole exploration to **one** read-only subagent in a fresh context, so the file reads stay out of this conversation:
<!-- claude -->
the Agent tool with `subagent_type: "Explore"`. It keeps `Bash`, so the brief also says "do not edit files"; check `git status` afterwards.
<!-- /claude -->
<!-- codex -->
spawn the `explorer` agent.
<!-- /codex -->
If no such subagent is installed, do the exploration yourself with the same brief.

Give it the user's question, any paths or names from the conversation, and this brief:

> You are writing an architectural explanation for a senior engineer. Explore the codebase and write an explanation that a senior engineer unfamiliar with this area could read and walk away with a solid mental model, well enough to start working in it confidently. Cover the main modules and how they connect, the runtime flow for the main path, where state lives, and the seams where behavior is extended or swapped. For "where should this live" questions, name the owning module and the layer, and why. Cite `file:line` for every claim. Use the terms in `GLOSSARY.md` when the project has one. You have read-only access: do not edit files.

## 2. Present

Present the subagent's explanation. Light edits for clarity or context from the conversation are fine; do not substantially rewrite it. Spot-check one or two of its `file:line` citations before presenting, and correct anything that does not hold.

## Credits

Adapted from cursor/plugins (pstack/skills/how) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

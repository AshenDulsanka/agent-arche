---
name: to-spec
description: Turn the current conversation into a spec (PRD) and publish it to the project tracker, synthesizing what was already discussed without a new interview. Use when the user asks to write up the discussed work as a spec.
manual: true
short-description: Turn the conversation into a published spec
---

This skill takes the current conversation context and codebase understanding and produces a spec (you may know this document as a PRD). Do NOT interview the user: synthesize what you already know.

The issue tracker and triage label vocabulary should be documented under `docs/agents/`. If that context is missing, follow `{{SKILLS_DIR}}/project-startup/SKILL.md` when it is installed; otherwise draft locally and ask only for the tracker destination and label vocabulary before publishing.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use the vocabulary of the project's domain glossary (`GLOSSARY.md`, or the glossaries a `GLOSSARY-MAP.md` lists) throughout the spec, and respect any ADRs in `docs/adr/` in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

Check with the user that these seams match their expectations.

3. Write the spec using the template below. Show the draft before creating or updating anything in an external tracker. After the user approves publication, use the configured workflow in `docs/agents/issue-tracker.md` and apply the configured `ready-for-agent` label. When the work came from a wayfinder map (`work/<feature-slug>/map.md`) and the tracker is local, write the spec to `work/<feature-slug>/spec.md` so the map shows it.

<spec-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should be extremely extensive and cover all aspects of the feature.

## Implementation Decisions

A list of implementation decisions that were made. This can include:

- The modules that will be built/modified
- The interfaces of those modules that will be modified
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts
- Specific interactions

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts: not a working demo, just the important bits.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Which modules will be tested
- Prior art for the tests (i.e. similar types of tests in the codebase)

## Out of Scope

A description of the things that are out of scope for this spec.

## Further Notes

Any further notes about the feature.

</spec-template>

After publication, offer to split it with `{{SKILLS_DIR}}/to-tickets/SKILL.md` when it is installed and the spec is large enough to benefit from independently verifiable vertical slices. Do not create tickets unless the user asks or approves that next step.

## Credits

Adapted from mattpocock/skills (skills/engineering/to-spec) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

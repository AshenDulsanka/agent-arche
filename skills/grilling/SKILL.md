---
name: grilling
description: Interview the user in rounds, with a recommended answer for every question, until a plan, decision or idea is fully specified. Use when the user says grill me or wants to stress-test their thinking.
argument-hint: "[plan, decision or idea]"
manual: true
short-description: Stress-test a plan in rounds of questions
---

# Grilling

Interview the user relentlessly until you reach a shared understanding. Do not act on the plan until the user confirms you got there.

## Rules

- **Facts are your job; decisions are the user's.** Never ask the user for something you can look up in the code, docs or tools. Put every decision to the user and wait.
- **Recommend an answer for every question**, worded so that "yes" accepts it.
- **Nothing silently assumed.** The session ends only when every branch has been visited.
- **In a project with code or a domain**, also follow `{{SKILLS_DIR}}/domain-modeling/SKILL.md` while grilling: challenge terms against `GLOSSARY.md`, cross-check claims against the code, and record resolved terms as they settle. Skip this when that skill is not installed or the topic has no domain (a personal decision, a trip).

## The design tree

Map the topic as a **design tree**: every decision branches into the decisions that hang off it. Work it in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask now without guessing at answers you have not heard. A question whose answer depends on another open question in this round belongs to a later round.

Each round:

1. Recompute the frontier from everything settled so far.
2. Find the facts the frontier needs. For a lookup that takes more than a few tool calls, use one read-only subagent in a fresh context and keep only its conclusion:
<!-- claude -->
   the Agent tool with `subagent_type: "Explore"`.
<!-- /claude -->
<!-- codex -->
   spawn the `explorer` agent.
<!-- /codex -->
   Look it up inline when no subagent is installed.
3. Ask the whole frontier in one message, numbered, in the format below. Then wait.
4. Fold the answers in. Settled decisions push the frontier outward; a surprising answer may reopen a settled branch. Say so when it does.

Format a round like this:

```
**Q1. <question title>**
<question body: context, the options, trade-offs; as long as it needs>

Recommended: <your answer, and why in one line>

---

**Q2. <question title>**
...
```
<!-- claude -->

When every frontier question has 2 to 4 discrete options and needs no long context, you may ask the round with `AskUserQuestion` (up to 4 questions per call, recommended option first, labelled "(Recommended)"). Use the text format otherwise, and always in `-p` mode.
<!-- /claude -->
<!-- codex -->

When every frontier question has a few discrete options and the session offers `request_user_input`, you may ask the round with it (recommended option first). Use the text format otherwise.
<!-- /codex -->

## Finish

The session is done when the frontier is empty. Then:

1. Summarize the shared understanding: the decisions, grouped by branch, each with its one-line reason.
2. List anything deliberately left open, and why.
3. Ask the user to confirm. Only then act on it, or hand off to the next step the user picks (for example `{{SKILLS_DIR}}/to-spec/SKILL.md` to write it up, or `{{SKILLS_DIR}}/wayfinder/SKILL.md` when the grilling showed the effort is too big and foggy for one session).

## Credits

Adapted from mattpocock/skills (skills/productivity/grilling) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

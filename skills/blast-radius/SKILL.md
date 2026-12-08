---
name: blast-radius
description: Find what a change could break outside its diff and prove the one fact that makes it safe by running real code. Use for "blast radius of X", "what could this break", or a small diff you don't trust.
---

# Blast radius

Find what a change breaks somewhere else, before it ships. Listing callers is not the job; grep does
that in a second. The job is the breakage grep won't show you.

## Critical rule: don't trust your own writeup

A blast-radius writeup that sounds right is worthless; it reads as convincing whether or not it is
true. Find the one or two facts the change's safety depends on and **prove them by running code**.

For each such fact, get it as far down this ladder as is cheap, and say where it stopped:

1. You said so. Worthless on its own.
2. You pointed at the line: a real `file:line`, or the library's own source.
3. You showed the bad case can't happen: walked the failure step by step and it doesn't reach.
4. You ran it: a script or test that calls the real code and fails loudly if you're wrong.
5. You reproduced it in the running app.

Step 4 is usually one small script that imports the same library version the app ships and calls the
exact function you're worried about. Run it in the project's dev container or via a make target.

## Steps

1. **Read the change.** The diff, the symbols it adds, changes and deletes, and what it now does
   differently, including what the diff doesn't spell out. For a PR, read its commits too.
2. **Find the one fact it's safe because of.** Most risky-looking changes are safe because of a
   single fact ("this call only drops already-dead cache entries"). If it holds, most risks clear at
   once. Spend your time here, not on a long list of maybes.
3. **Look where grep stops.**
   - The source of libraries you call, their pinned version and any local patch.
   - When things run: microtasks, teardown and unmount, retries, background jobs, request lifecycle.
   - What a symbol search misses: JSON an API returns, a DB column, a wire format, another language
     or service reading the same bytes, config and env vars, a feature flag, code several hops
     downstream, persisted data written by the old version.
4. **Be honest about each risk.** Give it a real likelihood and a real cost. Keep confirmed risks;
   list checked-and-cleared ones separately. Cite real `file:line`; a search that finds nothing is
   still an answer. Never invent a caller or an API.
5. **Prove the one fact.** Write the script or test, run it, and show what happened.

For a wide change, split the search across read-only subagents and merge their findings, then do
the proof yourself:
<!-- claude -->
use the Agent tool with `subagent_type: "Explore"`, one per area.
<!-- /claude -->
<!-- codex -->
spawn the `explorer` agent, one per area.
<!-- /codex -->
Without subagents, search the areas one by one.

## What to hand back

- **What it does.** What changed, including the part that isn't obvious.
- **The one fact it's safe because of.** State it, the ladder step reached, and the proof. If you
  could not prove it, write **unproven**.
- **Risks.** For each: how it breaks, `file:line`, likelihood and cost, how to check. Show the proof
  for the ones that matter.
- **Cleared.** What you checked and why it is fine.
- **Before you merge.** The cheapest test or repro that would catch the real bug, including the
  script you wrote.

Write it plainly (see `{{SKILLS_DIR}}/writing/SKILL.md` when installed), cite real code, and strip
anything private before it goes anywhere public.

## Credits

Adapted from cursor/plugins (pstack/skills/blast-radius) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

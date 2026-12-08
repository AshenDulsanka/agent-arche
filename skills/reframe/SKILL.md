---
name: reframe
description: Restate the user's goal, teach the expert vocabulary for what they are building, borrow terms from neighboring fields that solved the same problem, then rewrite their description with the new words. Use when the user says reframe.
argument-hint: "[what you are building]"
manual: true
short-description: Learn the expert words for what you are building
---

# Reframe

You can only ask for what you can imagine, and you can only imagine what you have words for. Give the user the words experts use for what they are building, so they can ask an agent for exactly that.

## Rules

- Work from the user's own files, code and description, not a summary of them.
- Every term gets a real source (project, paper, system or standard) that uses it that way. Open every link and confirm it uses the term that way; cut any citation that fails. Never invent a source.
- Rank by impact on what gets built, not by how impressive the word sounds.
- No padding, no preamble.

## Steps

1. **In your own words.** Restate what you think the user's goal is and what problem they are trying to solve, in two to four plain sentences. If you are unsure of something, say what you assumed. If the user corrects you, restate again before going on.
2. **Disambiguate.** If the description could name more than one problem, list the two or three problems it could be, each with the one term that names it and the sign that would tell it apart from the others. Pick the most likely one, say why, and continue with it.
3. **Expert terms.** Give 8 to 12 terms, ranked by how much each would change what gets built. For each:
   - the term, and its meaning in one plain sentence
   - the part of the user's description it names
   - one real project, paper or system that uses it that way, with a link
   - what it lets them ask an agent for
4. **Neighboring fields.** Pick 2 or 3 fields that solved the same shape of problem under other names. For each: what carries over, where the analogy breaks, and which of their terms come back with it.
5. **Blind spots.** Name what they did not mention but should care about, using the new words.
6. **Rewrite.** Rewrite their description with the new words, short enough to paste into a prompt or a spec.

To verify links, fetch each one (web fetch tool, or `curl -sL` in the shell). When no web access is available, say so and mark every citation as unverified instead of presenting it as confirmed.

## Credits

Adapted from cursor/plugins (pstack/skills/reframe and pstack/skills/in-your-own-words) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

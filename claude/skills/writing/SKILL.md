---
name: writing
description: Write or edit prose so a tired engineer gets it on the first read, with no AI tells. Use for docs, READMEs, RFCs, PR descriptions, commit bodies, code comments and review write-ups; not for product UI copy.
---

# Writing

Write so a tired engineer understands on the first read. Preserve meaning and match the intended
tone. When a rule makes a sentence worse, fix the sentence another way or leave it alone.

## Critical rules

- Cut every word that does no work. "In order to" becomes "to"; delete "it is important to note".
- Use the plain word: "use", not "utilize" or "leverage".
- Write the real symbol, file, flag or command name, not a synonym or a description of it.
- Be specific. Not "schema changes can cause issues" but "a column rename fails the build". Give the
  number.
- One idea per sentence. Split a sentence the reader has to reread.
- Active voice, present tense, "you" for the reader. Name the actor unless it is unknown or beside
  the point.
- Make every count, path or tree claim true at the commit that lands it, and give the command that
  regenerates it.
- Code formatting follows the repository's style and formatter.

## Cut AI tells

Scan the text for these, then rewrite:

1. Trailing "-ing" phrases that add no fact ("highlighting...", "ensuring...").
2. Vague attributions ("experts believe"). Name the source or delete.
3. AI vocabulary: additionally, crucial, delve, enhance, foster, landscape, pivotal, showcase,
   testament, underscore, vibrant, seamless, robust, comprehensive.
4. "Serves as", "stands as", "boasts", "features" where "is" or "has" works.
5. "Not just X, but Y". State the point.
6. Ideas forced into threes.
7. Several names for one thing. Pick one and repeat it.
8. "From X to Y" when X and Y are not on a real scale.
9. Em dashes, en dashes or hyphens used as dashes, and parentheses standing in for them. Use a
   period or a comma.
10. A colon used mid-sentence as a connector. Colons go before a list or an example.
11. Bold on every proper noun, or a bold label that restates its line
    ("**Performance:** Performance improved..."). A bold lead-in that adds new detail is fine.
12. Title Case headings. Use sentence case.
13. Decorative emojis, curly quotes.
14. Chatbot phrases ("I hope this helps!", "Let me know if..."), praise or agreement openers.
15. More than one hedge. Keep "may" at most.
16. Generic conclusions. State specific plans or facts.
17. Abstract metaphor nouns: substrate, wedge, vector, nexus, primitive, surface, scaffolding,
    paradigm, ratchet, north star, flywheel. Use the concrete word.
18. How it feels instead of what it does. Name the mechanism or the number. Cut any sentence that
    could appear unchanged in another project's docs.
19. Adverbs doing a verb's job. Use a stronger verb.
20. Metaphor, aphorism, personified code or figurative verbs where a literal phrase exists.
21. Dropped articles, verbs, arrows and abbreviations. Write whole sentences.

## Pick the mode first (docs)

One document, one mode. Split and link instead of mixing.

- **Tutorial**: learning by doing. Every step produces a visible result; say what they should see.
- **How-to**: steps to a goal. Assume competence. Action only. Name it by the task.
- **Reference**: facts for lookup. Dry, complete, sure. Mirror the structure of the thing described.
- **Explanation**: one bounded topic, the why: decisions, history, constraints, alternatives.
  Opinion belongs here and nowhere else.

For sentence-level rules in instructions and docs (commands, list structure, ambiguity, sentence
length), read `references/style-layers.md`.

## By artifact

- **PR description**: a briefing a reviewer reads in under a minute. What changed for users, how
  it was checked, risks (migrations, config, new environment variables), what was not tested. Link
  logs and long tables instead of pasting them.
- **Commit body**: why the change was made, when the subject does not say it. Wrap at 72.
- **README**: what it is, how to run it (the real make targets), how to test it, where to go next.
- **Code comments**: only what the code cannot say (an external constraint, a public API
  contract). See `.claude/skills/deslop/references/comment-pass.md` when installed.
- **Product UI strings** are not docs; follow the product's copy guidelines.

## Credits

Adapted from cursor/plugins (pstack/skills/unslop, pstack/skills/technical-writing) at ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8, MIT, © 2026 Lauren Tan.

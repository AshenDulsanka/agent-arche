---
name: wayfinder
description: Chart a decision map under work/<slug>/ for an idea too big or foggy for one session, then resolve its decision tickets one per pass until the way is clear. Use when the user says wayfinder or wants to plan a large, unclear effort.
argument-hint: "[idea, or work/<slug>/map.md [ticket]]"
manual: true
short-description: Chart and resolve a decision map for a big, foggy effort
---

# Wayfinder

A loose idea is too big for one session and wrapped in fog: the way from here to the **destination** is not visible yet. Wayfinding finds that way instead of charging at the destination. Chart it as a **shared map** under `work/<feature-slug>/`, then work its **decision tickets** (questions whose resolution is a decision, not slices of a build) one at a time until the route is clear.

## Rules

- **Plan, don't do.** Each ticket resolves a decision; the map is done when nothing is left to decide. The pull to just build is the signal you reached the edge of the map and should hand off. Only the map's **Notes** can override this.
- **The map is an index, not a store.** Resolved tickets get a one-line gist and a link; the answer lives on the ticket. Live tickets are not listed in the map body: scan `issues/` for the frontier.
- **Refer by name.** In anything the human reads, call a map or ticket by its title, with the path as a link inside the name. Never a bare number or slug.
- **Resolved terms go in the glossary.** A pass that resolves a term is not done until the term is in `GLOSSARY.md` (format and lazy creation: `{{SKILLS_DIR}}/domain-modeling/SKILL.md`; legacy `CONTEXT.md` counts). Language still in play stays a ticket or fog.
- **Never answer for the human.** A HITL ticket resolves only through a live exchange.
- **Leave `work/` untracked.** Add `work/` to `.gitignore` if it is not ignored; delete the folder once the effort ships.
- **Orca worktrees:** untracked files do not reach other worktrees. The map lives in the checkout where it was charted; sessions in other worktrees work it by its absolute path. Expect parallel sessions to edit `work/<feature-slug>/` at the same time: always claim before work and re-read a ticket before writing it.

Read [references/tickets-and-fog.md](references/tickets-and-fog.md) before creating or resolving tickets: ticket types, frontier, fog, out of scope and ADR offers. Read [references/map-layout.md](references/map-layout.md) for the map and ticket templates.

## Asking the user

For a discrete decision with 2 to 6 clear options, use a structured question:
<!-- claude -->
`AskUserQuestion` (absent in `-p` mode: ask in plain text with the same options in the same order).
<!-- /claude -->
<!-- codex -->
`request_user_input` when the session offers it; otherwise ask in plain text with the same options in the same order.
<!-- /codex -->
Put every fact needed to choose inside the question and option text. Free-form answers stay in plain chat. One decision at a time.

## Render the map

After every change to the map or its tickets, regenerate the view (never edit `map.html` by hand):

```bash
node "{{SKILL_DIR}}/scripts/render-map.cjs" work/<feature-slug>
```

Tell the user the path to `work/<feature-slug>/map.html` the first time. It also shows `spec.md` and `tickets/` once to-spec and to-tickets write them there.

## Mode 1: Chart the map

Entry: **fresh** (a loose idea: start at step 1), or **mid-session** after a grilling session the user turned into a map (destination already named: restate it in the map and start at step 2).

1. **Name the destination.** Grill the user (`{{SKILLS_DIR}}/grilling/SKILL.md` with `{{SKILLS_DIR}}/domain-modeling/SKILL.md`) until the destination is pinned: the spec, decision or change this map finds its way to. It fixes the scope. Record resolved terms. No ADR offers.
2. **Map the frontier.** Grill again, **breadth-first**: fan out across the whole space, surfacing open decisions and the first steps takeable now. Record resolved terms. **If there is no fog** (the way is already clear and the whole journey fits one session), skip the map and ask:
   - **Write a spec**: `{{SKILLS_DIR}}/to-spec/SKILL.md`, then `{{SKILLS_DIR}}/to-tickets/SKILL.md`, then implement one ticket per session. Recommend this when clearing context mid-build would force re-deriving seams or contracts, or when unsure.
   - **Implement now**: build in this session (`{{SKILLS_DIR}}/implement/SKILL.md` when installed).
   - **Stop.**
3. **Create the map** at `work/<feature-slug>/map.md`: Destination and Notes filled in, Decisions so far empty, fog sketched into **Not yet specified**, ruled-out work in **Out of scope**.
4. **Import locked decisions** when the session inherits decisions the user already accepted: follow [references/import-locked-decisions.md](references/import-locked-decisions.md). Then create the tickets you can specify now as `issues/NN-<slug>.md` with a `Type:` line, and wire `Blocked by:` in a second pass. Everything you cannot specify yet stays fog. Render the map.
5. **Start research.** For each `research` ticket, start its read-only subagent now (in parallel when there are several, each in a fresh context), as described in the ticket types reference. Claim each first.
6. **Stop.** Charting is one session's work: do not resolve HITL tickets and do not offer ADRs.

**Done when (chart):** every term resolved this session is in the glossary, and either the no-fog choice was made, or the map exists with wired tickets (plus imported resolutions), `map.html` is rendered, research is started, and the session stopped.

## Mode 2: Work through the map

The user gives a map path, and optionally a ticket. Without one, you pick the next decision.

1. Load the **map** (not every ticket body). Render it.
2. **Choose and claim.** Use the named ticket, else the first frontier ticket. Set `Status: claimed` before any work.
3. **Resolve it** as its `Type:` line says (the body never states the type). Open related or resolved tickets on demand; read the skills the map's Notes name. When in doubt, grill with domain-modeling. Defer ADR offers to close. Record resolved terms.
4. **Record.** Append `## Answer`, set `Status: resolved`, and add a line to Decisions so far (ticket link + one-line gist). Never delete the ticket.
5. **Offer an ADR** only when the criteria in the reference hold.
6. **Update the map.** Add newly surfaced tickets (create-then-wire). Graduate fog the answer made specifiable and remove it from Not yet specified. Rule tickets past the destination out of scope. Update or delete tickets the decision invalidated. Render the map.
7. **Continue, hand off, or stop.** Only after steps 4 to 6. Ask with a structured question. Context bias (a heuristic; there is no meter): early in the session recommend **Continue**; past roughly 120k tokens or when the thread feels lossy, recommend **Hand off**.
   - **Continue**: claim the next unclaimed frontier ticket and go back to step 2. Skip tickets another session claimed, with a one-line note.
   - **Hand off**: follow `{{SKILLS_DIR}}/handoff/SKILL.md` when installed; otherwise write `.agent-arche/handoff.md` with the map's absolute path and "resume wayfinder Mode 2 on this map; take the next frontier ticket". Then stop.
   - **Stop**: the user re-invokes later.

   When every ticket is resolved, do not offer Continue; go to the next section.

**Done when (one pass):** exactly one ticket was claimed and resolved (or ruled out of scope), its terms are in the glossary, any ADR offer was handled, Decisions so far, fog and Out of scope reflect the outcome, new tickets are created and wired, `map.html` is rendered, and the step 7 question was answered.

## When the map is clear

Wayfinder decides; it does not ship. When every ticket is resolved and the destination is a change to build, ask:

- **Write the spec** (recommended): `{{SKILLS_DIR}}/to-spec/SKILL.md` writes `work/<feature-slug>/spec.md` when the tracker is local, then `{{SKILLS_DIR}}/to-tickets/SKILL.md` splits it into `work/<feature-slug>/tickets/`. Implement one ticket per session with a clear context between.
- **Implement now**: only when the whole build clearly fits this session.
- **Hand off**: when the context bias says so; the next session opens the chosen path.
- **Stop.**

When the destination was a decision rather than a build, summarize the route (Decisions so far) and stop.

## Credits

Adapted from Akindu23/my-agent-skills (skills/wayfinder, including scripts/map.html; renderer rewritten in Node) at 417f051002ec158a8a8316c11094768d89bb8d25, license pending, © Akindu23; Akindu23's version is a modified version of mattpocock/skills (skills/engineering/wayfinder) at b2fb44151ea2afdfc7a15b5928eff495285e2dc4, MIT, © 2026 Matt Pocock.

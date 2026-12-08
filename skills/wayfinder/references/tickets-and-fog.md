# Tickets, frontier, fog and ADR offers

Read before creating or resolving tickets.

## Ticket types

Every ticket is **HITL** (worked with a human who speaks for themselves) or **AFK** (driven by the agent alone). A HITL ticket resolves only through that live exchange; never answer the human's side yourself.

- **Research** (AFK): read documentation, third-party APIs or local knowledge to surface a fact a decision waits on. Use when knowledge outside the working directory is needed. Resolve it with one read-only subagent in a fresh context (not a fork):
<!-- claude -->
  the Agent tool with `subagent_type: "Explore"` (or `general-purpose` when it needs the web) with the ticket's question as its brief and "do not edit files".
<!-- /claude -->
<!-- codex -->
  spawn the `explorer` agent with the ticket's question as its brief.
<!-- /codex -->
  Inline when no subagent is available. Write its findings to `work/<slug>/research/NN-<slug>.md`; the ticket's answer links that file and states the fact in one or two lines.
- **Prototype** (HITL): use when "how should it look" or "how should it behave" is the question. Build the smallest throwaway version outside the main code (scratch dir or a throwaway branch never merged), show it, decide with the user, and link it from the ticket.
- **Grilling** (HITL): the default. A conversation following `{{SKILLS_DIR}}/grilling/SKILL.md` and `{{SKILLS_DIR}}/domain-modeling/SKILL.md` (plain one-question-at-a-time interview if they are not installed).
- **Task** (HITL or AFK): manual work that must happen before a decision can be made: sign up for a service to judge its API, provision access, move data so its shape can be seen. It does rather than decides, and earns its place only by unblocking a decision. Do it yourself when you can (AFK); otherwise hand the human a precise checklist (HITL). The answer records what was done and facts later tickets need (where credentials live, URLs, row counts). Never put a secret in the ticket.

## Frontier

- **Unclaimed**: no `Status: claimed` and no `Status: resolved` (a missing `Status:` line counts).
- **Claimed**: `Status: claimed`, written **first**, before any work.
- **Resolved**: `Status: resolved` plus `## Answer` (or an Out of scope line on the map).
- **Unblocked**: no `Blocked by:` line, or every listed ticket is resolved.
- **Frontier**: unclaimed and unblocked tickets; lowest number first.

Create-then-wire: write all new ticket files first (they need numbers), then add `Blocked by:` lines in a second pass. Link assets from the ticket; do not paste them in.

## Fog of war

The map is deliberately incomplete: do not chart what you cannot yet see. **Not yet specified** holds the dim view of in-scope decisions you can tell are coming but cannot pin down yet. Resolving a ticket clears fog ahead of it; graduate whatever is now specifiable into tickets and remove it from Not yet specified.

**Fog or ticket?** The test is whether you can state the question precisely now, not whether you can answer it now.

- **Ticket** when the question is sharp, even if blocked.
- **Not yet specified** when you cannot phrase it that sharply yet. Do not pre-slice fog into ticket-sized pieces; one patch may become several tickets, or none.

Not yet specified excludes what is decided, what is already a ticket, and what is out of scope.

## Out of scope

The destination fixes the scope. Work beyond it is **out of scope**, not fog, and never graduates; it returns only if the destination is redrawn, as a fresh effort. When an existing ticket turns out to sit past the destination, set `Status: resolved` and add one line to the map's **Out of scope** (gist, why, ticket link). Keep it out of Decisions so far, which records only the route actually walked.

## ADR offers

The answer lives on the ticket. An ADR is a promotion for durable project law, not a deliverable.

- **While charting:** never offer ADRs.
- **While resolving a ticket:** defer the ADR offers domain-modeling would make until ticket close.
- **On ticket close:** apply the three ADR criteria from `{{SKILLS_DIR}}/domain-modeling/references/ADR-FORMAT.md` (hard to reverse, surprising without context, a real trade-off). Research and task answers rarely qualify. If all three hold, offer an ADR. On accept, write it in that format and add the ADR link to the ticket's Decisions so far line, keeping the ticket link. On decline, move on and do not re-offer for that ticket.
- Never delete or rewrite a ticket because an ADR was written; tickets stay the debate trail.

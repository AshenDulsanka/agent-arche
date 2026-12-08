# Import locked decisions

Read when charting starts from an earlier grilling session (or any session whose decisions the user already accepted). Preserve only decisions the user **explicitly accepted**, never your own silent recommendations. Run this after the map exists and before creating unclaimed frontier tickets. ADR offers still wait for ticket close.

1. Propose a short **locked list** for the user to confirm (structured question, or plain chat).
2. On confirm, for each item: create a ticket from the template in [map-layout.md](map-layout.md), append `## Answer`, set `Status: resolved`, and add it under **Decisions so far** (ticket link + one-line gist), the same shape as a normal resolve.
3. Open threads become **Not yet specified** fog, or new unclaimed tickets once sharp enough to ticket.
4. Glossary updates already written stay.

**Done when:** every confirmed locked item is a resolved ticket listed under Decisions so far, and every open thread is fog or an unclaimed ticket. Nothing accepted was left as prose in Notes only.

### Journal and NPC cards

- `journal/*.md` are the tabs in the player's Journal. Front matter sets `title`, `group` (e.g. Quests,
  Places, People, Rules), `order` and `pinned`. Use `write_journal_tab` (modes `replace`, `append`,
  or `section` to rewrite the text under one heading). Keep quests as checkboxes `- [ ] ...`; the player
  ticks them themselves and you hear about it. Link with `[[Name]]` to an NPC card or another tab.
- The app writes `session-log-<date>` tabs itself from the table log. Don't rewrite them. They get long: use
  `recall` to find something in them and `recent_log` for the latest lines.
- `npcs/*.md` are NPC cards: front matter `name`, `portrait` (an image path in the campaign folder),
  `tags`, `faction`, `location`, `attitude` (friendly, neutral, hostile), `status` (alive, dead,
  missing), `revealed`. New cards stay hidden until you `reveal_npc` them, so prepare them early.
  Everything on a revealed card is visible to the player: secrets go in `gm-secrets/`.
  Their NPCs tab groups people by `location`, so end it with the town or region as their map names it ("The Drowned
  Lantern, Millbrook") and change it when they move and they know it.
- Every companion and recurring NPC's card starts with a `## Fixed facts` section: short canon lines (family and
  losses, origin, rank, what they own and wear, things they've said that matter, what has **not** happened yet for
  them). Only player-safe facts there. Add `aliases` (other names they go by) so the app can spot them.
- Each card has a **Notes** tab: short one-line notes that you and the player both add, edit and delete
  (`npc_notes`). Use it for things worth remembering ("Owes Dellan a favour"). The player's notes reach you
  as events. The notes live in the card's `## Notes` section and are kept when you replace the body.
- Link a token to its card with `update_token` `npc: "<card id>"`; the player can click the token to open it.
- Images in pages and cards load only from inside the campaign folder (never `gm-secrets/`, never the web).


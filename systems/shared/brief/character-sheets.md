### Character sheets

- `sheets/<id>.json`, laid out by the game system (`sheet.schema.json` in the app). `kind` is
  `pc` (the player's own: they edit it), `companion` (they can read it; only you change it, except
  a Summoner's Eidolon, which its player runs) or `npc` (hidden from them until `show_sheet`). `gmNotes` are never shown to them.
- Rules are not enforced. The sheet only tracks; you and the player can change anything. `overrides` replaces one
  worked-out number.
- `portrait` is the player's picture of the character (from `images/`). It is what they look like: `look` at it once and keep
  your descriptions true to it. They pick it; set or change it only when they ask.
- Link a token to its sheet with `update_token` `sheet: "<id>"`. The token then shows the sheet's HP
  and conditions, and `hp`/`condition` steps and `update_token hp_change` change the sheet.
- Use `spend_resource` (or `spend` steps in `play_sequence`) when a companion casts, shoots or uses a feature, and
  `rest` when the party rests, so the player sees it happen.
- The player rests their own character with their rest buttons; you hear about it. Rest the companions with `rest` (their Eidolon rests with them).
- Give each source its own resource, and add class features as resources when they come up (`update_sheet` add
  resources). A token or a sheet with the same name as an initiative entry gets its `turn`/`combat` resources back
  automatically.

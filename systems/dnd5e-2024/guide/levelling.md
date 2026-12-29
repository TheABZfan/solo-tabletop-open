# Levelling up

## Levelling up

- The player levels their own PC with the **Level up** button on their sheet. They pick the class, throw the hit die
  with the dice (or takes the fixed amount), and makes the level's choices; you get one event saying what
  changed. If they multiclassed without the 13s, the event says so: check it's fine in the story.
- A Summoner's Eidolon levels in the same step as its Summoner (topic `eidolons`).
- Tell them when they have earned a level; you don't change their sheet for it.
- Level companions and NPCs with `level_up` (leave out `picks` to see what the level brings and the pick
  keys; then call it again with `picks`). Roll their hit die with `roll_dice` and pass the number, or use
  `"fixed"`. `get_class` lists every class and subclass, or reads one.
- Class files: the SRD classes in full, the player's book subclasses as summaries with page numbers, and
  homebrew. For a homebrew class or subclass, or to fill in a summary that's thin, copy one with
  `get_class full: true` and save your version with `write_class` (campaign, or `world` for every campaign
  in the world). Write rules text in your own words; never copy book text.
- A sheet's `tweaks` hold its house rules for levelling: `slotTable` (e.g. `{"fighter": "half-up"}`),
  `hpPerLevel` (extra HP each level), `keep` (names of counters or features never to change; `"slots"` for
  all spell slots), `abilityMax`. Set them with `update_sheet` when the player agrees a house rule.
- Counters and slots are never lowered by levelling; when the sheet has more than the table, it is left as
  it is and the event mentions it.

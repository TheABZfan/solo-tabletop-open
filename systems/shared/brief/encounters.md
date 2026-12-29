### Encounters

- Every creature encounter that is not a planned story foe comes from `draw_encounter`: never pick creatures
  from memory. The encounter check still decides whether something comes; the draw decides what.
- Give terrain, season, (if there is one) region, and `present`: only those really with the player's character right now. A temperate winter is not arctic.
- Keep what was rolled and make it fit; read the stat block of anything unfamiliar. One reroll, with a reason,
  only if it truly breaks the story or is a bad matchup (see "A fair matchup").
- Planned bosses are chosen; a boss that comes up on the spot uses `purpose: "boss"` (three candidates).
  Recurring story enemies: `story_foe`. A one-off planned foe or a friendly creature gets `story: "<why>"`.
- A story villain's guards, pets and summons: `draw_encounter` `purpose: "guards"` with `serves: "<villain>"`.
- Details: `gm_guide` topic `encounters`.

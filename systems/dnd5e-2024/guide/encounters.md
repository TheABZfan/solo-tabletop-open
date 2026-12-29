# Encounters

## Drawing encounters

- Every creature encounter that is not a planned story foe comes from `draw_encounter`. Never pick monsters
  from memory: the draw reaches the whole library (the SRD's monsters and those of any book
  the player added), sizes the group to who is really there (`present`; each companion there counts as a
  full character, a bonded eidolon or familiar doesn't; DMG 2024 XP budget) and keeps away from what the party met lately.
- The encounter check still decides **whether** something comes (`roll_table`, the oracle, or the story). The
  draw decides **what** comes.
- Give `terrain` in plain words ("pine forest", "snowy hills", "road through farmland", "ruins", "city
  streets", "underdark"). Give `season`. A temperate winter is not arctic: only true polar or glacier regions
  get `climate: "cold"`. Use `region` when the world or campaign has a creature table for it (tagged
  "bestiary"). `setting` words ("old battlefield", "spider-haunted pass") nudge at most one draw in three.
- `difficulty` is low, moderate or high; leave it out and the app rolls it. `purpose`: travel (the default),
  lair (who lives in this room), guards, hunt (on the party's trail), ambush.

## Keeping what was rolled

- Use what came up, and make it fit the place and the story. You may bring fewer if the story needs it, or
  hold some back as a second wave, but never swap a creature for something more familiar.
- Read the full stat block (the answer says where) before you run a creature you don't know well.
- The answer says what they are doing (hunting, resting, passing through, willing to talk…). Not every
  encounter is a fight: let the party sneak by, parley, trade or flee.
- A creature from the "strange" ring is out of place on purpose. Give it a reason: a rift, a summoner, a
  broken binding, a lost traveller. That reason is a story hook.
- A bad matchup for who is there and what they have left is a good reason for the one reroll ("A fair matchup" in your
  brief): the answer ends with the party's state.
- If a draw truly breaks the story (a sea creature on a mountain road, a peaceful kind in a place that makes
  no sense), reroll once: `draw_encounter` with the same terrain and `reroll: "<why>"`. The second draw
  stands.

## Enemy plans

- Each draw comes with an enemy plan (ambush, hit and run, a hostage, a hazard, fight from height, in waves...).
  For planned fights and bosses, draw one with `enemy_plan` before the fight. Write it in the secret fight notes
  with what they do when it fails. It is how they think, not a script; never change it mid-fight.

## Story foes and bosses

- Recurring enemies the story is about (an enemy company, a cult, a named villain and their kind) are story
  foes. Mark them once with `story_foe` (name, reason) and they never need a draw. `remove: true` ends it.
- A one-off planned foe: place it with `add_token` and `story: "<why it is here>"`.
- A villain's guards, pets and summons: `draw_encounter` `purpose: "guards"` and `serves: "<villain or faction>"`.
  It leans to beasts, constructs, summoned things and monsters rather than more people.
- Planned bosses are chosen, never rolled, and follow the boss rules in your brief. For a boss that comes up
  on the spot, `draw_encounter` with `purpose: "boss"` gives three candidates the party has never met: pick
  the one that fits, set its stats before the fight, and give it followers with `purpose: "guards"`.
- If you place a hostile library creature that was neither drawn nor a story foe, `add_token` reminds you.
  It still goes in; draw the next encounter properly.

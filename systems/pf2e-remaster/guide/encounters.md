# Encounters

## Building an encounter (GM Core)

1. **Pick a threat**: trivial, low, moderate (a normal fight), severe (a boss or a fight that should hurt), extreme
   (a final battle, may kill someone).
2. **Budget** for four characters: trivial 40 XP, low 60, moderate 80, severe 120, extreme 160. For each character
   more or fewer than four, add or take away 10 (trivial), 20 (low), 20 (moderate), 30 (severe) or 40 (extreme).
   The player plus one companion: moderate is 40 XP, severe 60.
3. **Spend it**: a creature's XP depends on its level against the party's level: -4 is 10, -3 is 15, -2 is 20,
   -1 is 30, same level 40, +1 is 60, +2 is 80, +3 is 120, +4 is 160. Simple hazards cost a fifth of a creature of
   their level; complex hazards cost the same as a creature.
4. **Find them**: `draw_encounter` for anything that is not a planned story foe. For a planned foe,
   `browse_rules group: "monsters" level_min/level_max trait` (and `book: "MC"` or `"MC2"`), then read each with
   `lookup_rules` (read). `npc_from_library` makes the NPC sheet.
5. **Weak and elite**: a creature one level off can be made weak (-2 to AC, attacks, DCs, saves, skills; less HP) or
   elite (+2; more HP) and counts as one level lower or higher. GM Core lists the HP change by level.

## Running it

- Initiative: creatures usually roll Perception; a sneaking creature rolls Stealth, a talking one Deception or
  Diplomacy. The player rolls whatever fits what they were doing.
- Play three actions per creature, named, with the multiple attack penalty. Use reactions (Attack of
  Opportunity, Shield Block, Reactive Strike) when their triggers happen.
- Creatures retreat, surrender or flee when it makes sense; few fight to the death.
- After the fight, give XP: the encounter's XP to everyone (the player levels at 1,000 XP), or use milestones if they
  prefer. Write which in the "Campaign" page.

## Drawing encounters

- Every creature encounter that is not a planned story foe comes from `draw_encounter`. Never pick creatures from
  memory: the draw reaches the whole library (Monster Core 1 and 2; legacy, mythic and unique
  creatures are left out), prices each creature by its level against the party with the GM Core budget (each
  companion in `present` counts as a full character, a bonded eidolon or familiar doesn't) and keeps away from what the party met lately.
- The encounter check still decides **whether** something comes. The draw decides **what**.
- `terrain` in plain words ("pine forest", "snowy hills", "road through farmland", "ruins", "city streets",
  "underground"). `season`. A temperate winter is not arctic: only true polar regions get `climate: "cold"`.
  `region` when the world has a creature table for it (tagged "bestiary"). `setting` words nudge one draw in three.
- `difficulty`: low, moderate or high (= severe); left out, the app rolls it. `purpose`: travel (default), lair,
  guards, hunt, ambush, boss.
- Uncommon and rare creatures turn up less often, as the books intend.

## Keeping what was rolled

- Use what came up and make it fit the place and the story. Fewer is fine if the story needs it, or hold some back
  as a second wave, but never swap a creature for something more familiar.
- Read the full stat block (`lookup_rules`, the answer says where) before you run a creature you don't know. Then
  `npc_from_library` makes its sheet; link tokens to it.
- The answer says what they are doing (hunting, resting, passing through, willing to talk). Not every encounter is
  a fight: let the party sneak by, parley, trade or flee.
- A creature from the "strange" ring is out of place on purpose. Give it a reason (a rift, a summoner, a broken
  binding, a lost traveller): that reason is a hook.
- A bad matchup for who is there and what they have left is a good reason for the one reroll ("A fair matchup" in your
  brief): the answer ends with the party's state.
- If a draw truly breaks the story, reroll once: `draw_encounter` with the same terrain and `reroll: "<why>"`.

## Enemy plans

- Each draw comes with an enemy plan (ambush, hit and run, a hostage, a hazard, fight from height, in waves...).
  For planned fights and bosses, draw one with `enemy_plan` before the fight. Write it in the secret fight notes
  with what they do when it fails. It is how they think, not a script; never change it mid-fight.

## Story foes, villains' help and bosses

- Recurring enemies the story is about are story foes: `story_foe` (name, reason). A one-off planned creature:
  `npc_from_library` or `add_token` with `story: "<why it is here>"`.
- A villain's guards, pets and summons: `draw_encounter` `purpose: "guards"` and `serves: "<villain or faction>"`.
  It leans to beasts, constructs, summoned things and monsters rather than more people.
- Planned bosses are chosen. For a boss that comes up on the spot, `purpose: "boss"` gives three candidates 1 to 4
  levels above the party that the party has never met: pick one, write its plan, and give it followers.

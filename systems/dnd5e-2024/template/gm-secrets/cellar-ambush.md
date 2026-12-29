# Demo: the cellar under the Drowned Lantern

Switch to it with `set_scene` id `under-cellar`. Fog is on and the cellar is dark: the Hero's torch lights
40 ft (20 bright, 20 dim). Mira has no darkvision.

- **Foot of the stairs** (B2–G7). Door east at G5 (closed). Door south at C7: locked, rusted shut.
  Tobin (upstairs) has the key: unlock with `set_door` `{"cell": "C7", "side": "s", "locked": false}`.
- **Storeroom** (N2–T8): crates, barrels, and a brazier someone left burning at R4. Someone was here recently.
- **Smugglers' den** (P11–X17), down the passage through the door at Q8 (south side). A lantern on the
  table at V13 lights the room, so once the door opens the party sees straight in. Two smugglers (SRD
  Bandit): the Lookout at R12 watches the passage; the other plays dice at T14. They are not hidden, just
  out of sight, so they appear the moment the party can see them.
  Their loot is the hidden pile `smugglers-strongbox` (a sack at W16): two shortswords, 14 arrows, a Potion of
  Healing, rope, 23 gp 41 sp 60 cp and an unidentified Ring of Protection ("Tarnished silver ring"). Reveal it
  with `update_loot` `{"id": "smugglers-strongbox", "hidden": false}` once the den is searched.
- **Flooded vault** (B13–K17), behind the locked door: knee-deep water (difficult), a fallen pillar, and a
  ghoul (SRD Ghoul, darkvision 60 ft) at H15 that waits in the dark.

## If the party opens the door at Q8

Roll the Lookout's Perception in secret, then (if it notices them) start initiative and play:

```json
{ "steps": [
  { "type": "say", "speaker": "Smuggler Lookout", "text": "Visitors! Douse the light!" },
  { "type": "effect", "preset": "bolt", "from": "Smuggler Lookout", "to": "Hero" },
  { "type": "roll", "formula": "1d20+3", "reason": "Lookout's crossbow at Hero" }
] }
```

On a hit, the damage, then the other smuggler throws a flask of oil (a burst with a travelling mote):

```json
{ "steps": [
  { "type": "roll", "formula": "1d8+1", "reason": "Crossbow damage" },
  { "type": "hp", "token": "Hero", "change": -5, "damage_type": "piercing" },
  { "type": "next_turn" },
  { "type": "move", "token": "Smuggler", "to": "S12" },
  { "type": "effect", "preset": "burst-fire", "from": "Smuggler", "at": "Q10", "radius": 5, "travel": true, "show_area": true },
  { "type": "next_turn" }
] }
```

If the lantern is doused, make the den dark again with `update_map` (remove the light shape) and the
party only sees by torchlight.

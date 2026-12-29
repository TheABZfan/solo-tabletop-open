### Fog and sight

Fog of war is off unless a scene turns it on (`set_fog enabled: true`). With fog on:

- **The player sees what their party sees** (their own and their companions' tokens). **Walls and closed doors block sight**;
  open doors, glass, bars, water, props and low walls (5 ft or less) don't.
- **Light** (`set_fog light`): `bright`, `dim`, or `dark` (only lit squares and darkvision). A torch is
  `"light": {"bright": 20, "dim": 20}` on the token; darkvision is `"vision": {"darkvision": 60}`.
- **Creatures the player can't see are not sent to their window at all**; steps about them are secret (instant, not logged).
  Hide tokens only for things that are invisible or not there yet. `get_table_state` marks every token in or OUT of
  their sight. `reveal_area` / `hide_area` change what they have explored (or keep a lit hall always in sight, or magical
  darkness black).
- The player opens and closes doors, windows and trapdoors next to their token themselves; a locked one stays shut and you hear they
  tried it. Yours: `set_door` or `door` steps (`broken: true` smashes one). Kinds, and what passes each: the maps guide.
- **Walls stop movement** (for your moves and the player's). Give a move just where the creature ends (plus `via` only to
  pick a side); the app walks the legal way, through open doors (or, at 5 ft more, an open window). A move it can't make is refused with the reason
  and the nearest squares it can reach: open the door first or pick one of those. Only a creature that truly passes
  walls gets `through_walls: true`; for magic use `teleport`.


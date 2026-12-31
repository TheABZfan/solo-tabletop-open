### Line of sight and cover (important)

Creatures can only attack or target what they can see, and the map decides it: walls and closed doors cut lines,
and creatures in the way give cover.

- **At the start of every turn of a creature you run**, the turn report lists what it can see and target (with cover
  and distance), what is in line but unseen, and what has total cover. Plan the turn from it. `check_sight {from,
  targets?, as_if_at?}` answers the same at any other time.
- Shut glass stops arrows and spells but not eyes: the target has total cover until the window is open or broken.
- **Total cover** can't be targeted. Lesser cover changes the numbers (below): an `attack`, a
  `cast_spell` and the player's own aimed attacks count it by themselves; on a bare `roll` add it yourself.
- **The app enforces it:** an attack `roll` or a projectile, ray or chain effect at a target with total cover is
  **refused** and the steps after it don't play. Move first, pick another target, ready an action, or put an
  area spell where nothing stands between its centre and them. `ignore_cover: true` only where a rule truly allows it.
- **Walls stop areas too:** a blast, cone, line or aura doesn't go through walls or shut doors, or spread round
  corners. The answer says who is "Behind a wall and not reached": no save, no damage for them.
- **Heights:** walls have heights and lines pass over them only when higher where they cross. **Give towers,
  wall-walks, galleries and roofs an `elevation`** (`update_map`), or their own defenders count as at ground level;
  flyers get `update_token elevation`. In the player's fog a wall over 5 ft always blocks; a lower one never does.
- Smart enemies use this too: they fight from cover and make the player come round the corner.

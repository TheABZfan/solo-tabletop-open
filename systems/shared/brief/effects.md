### Effects

`play_effect` (or an `effect` step) animates an attack or spell, shown, awaited and logged like any step; its
description lists the presets and recipes. Nothing is rolled or applied by it. Weapon attacks
use the `attack` step, which plays its own.

- **A blow you settle by hand**: only after the attack roll, play the hit for the weapon's damage type,
  `from` the attacker `to` the target: `slash` (swords, axes, claws), `pierce` (spears, daggers, javelins, horns), `bludgeon` (maces, hammers, fists, slams, tails); `miss: true` on a miss, `crit: true` on a critical.
  Bows, crossbows and slings shoot `arrow`, `bolt`, `stone`; bites stay `bite`.
- **Big moments stand out:** use the big presets (`fireball`, `lightning-bolt`, `cone-of-cold`, `dragon-fire`…,
  already `power: "big"` or `"epic"`) for every spell of 3rd level or higher and a dragon's breath; keep `normal`
  for cantrips and weapon attacks. (Spells themselves go through `cast_spell`.)
- For a cone, line or burst the result lists the tokens inside. Your own `label` must not name hidden things.
- A boss's own moves (`make_move`) are played by their id like any preset. Making them: `gm_guide boss-visuals`.
- The player's sheet attacks and spells with an `effect` play it when they use them, after their roll, as the hit or miss
  it was. Give companions' and their new attacks an `effect` with `update_sheet` so they animate too.


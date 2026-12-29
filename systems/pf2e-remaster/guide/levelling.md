# Levelling up and building characters

2e sheets have their own wizard (systems/pf2e-remaster/classes and origins hold the class, ancestry,
heritage and background data; feats and spells come from the rules library).

## Building a level 1 character

- The player: the **Build character** button on a sheet with no class (or "Build a new level 1 character instead" in the
  Level up wizard). It replaces the sheet's numbers, features, actions and spells; inventory, notes and picture stay.
- You, in session zero: `pf2e_build_character sheet: "hero"` shows the questions so far. Answer with `picks`
  and call again; later questions appear as earlier ones are answered (heritage after ancestry, the class's choice
  after the class). Keys: `ancestry`, `heritage`, `background`, `class`,
  `option` (the class's choice), `ancestryBoostMode` ("standard" or "free"),
  `ancestryFree`, `backgroundBoost`, `backgroundFree`, `keyAttribute`, `freeBoosts` (4), `skills`,
  `backgroundSkill`, `lore`, `ancestryFeat`, `classFeat`, `skillFeat`, `cantrips`, `spells`, `name`,
  `armor` ("none", "light", "medium", "heavy"), `languages`. Then `apply: true`.

## Levelling up

- The player: the **Level up** button. You get an event with everything they took.
- Companions (or the player's character when they ask you): `pf2e_level_up sheet: "mira"`, then `picks` and
  `apply: true`. Keys: `boosts` (4 attributes at 5, 10, 15, 20), `skill`, `classFeat`, `skillFeat`, `generalFeat`,
  `ancestryFeat`, `rank0` (monk paths to perfection), `spells`,
  `cantrips`. You may name feats that aren't in the lists (homebrew); check they fit.

## What still needs you

- Feat effects beyond their text (Toughness: add the HP to `hp.max`; feats that grant focus spells: raise the
  Focus Points resource's max, up to 3; companions and familiars).
- Fighter weapon mastery and legend apply to one weapon group: the wizard raises the whole category, so note the group.
- Prepared casters change prepared spells day to day on the sheet; the wizard only adds spell slots.

# Class features on the battlemap

Every showy class and subclass feature from level 1 to 20 has an animation, played like a spell with `cast_spell`
(the log says "Berno uses Action Surge."). The `spell` is the feature's name as the class files and sheets write it;
aliases work too ("Channel Divinity: Turn Undead", "Metamagic: Quickened Spell", "Brutal Strike: Forceful Blow").
A spell of the same name always wins. Features that only change numbers (proficiencies, Extra Attack, Ability Score
Improvements, passive bonuses) have none: don't look for one.

## Using one

- Always `spend: false` (features have no slots; track uses on the sheet yourself). It never changes HP.
- `caster` is who uses it; `target`/`targets` the creatures, `at` the square for features that aim at a square or jump.
- **Saves**: give `save_dc` and the app rolls each target's save, then puts on what a failed save leaves (Stunned,
  Frightened, Restrained, Charmed, Prone) and pushes (Open Hand).
  The player rolls their own saves: ask them, then give `saved`.
- **Riders on a hit** (Sneak Attack, Divine Strike, Cunning Strikes, Stunning Strike, weapon
  masteries, Eldritch Smite): roll the attack first, and only on a hit (Graze, Potent Cantrip: on
  a miss) use the feature, so it always lands. No attack roll comes with it.
- **Lasting looks and auras**: Rage, Innate Sorcery, Dragon Wings, a paladin's auras (they follow the
  paladin with no end; `end_aura` when the paladin falls or dismisses one). End a
  look with `end_status` when it ends (Rage, Wild Shape, Bardic Inspiration once spent).
- **Rage**: cast plain `Rage`. A barbarian whose sheet has a path gets that path's own (a Berserker's
  axes clash). A creature without a sheet gets the plain red one, or name it: Berserker Rage.
- **Steps and jumps**: Step of the Wind, Bond Step and the like move
  the token with `at` (a teleport or a bound, never a slide).
- **Metamagic**: use the Metamagic option first (a flourish on the sorcerer), then cast the spell itself.
- Features that cast a spell (Divine Intervention's spell, say) play
  that spell: cast it by its own name.
- `again: true` for a later use: Quivering Palm's vibrations, Hurl Through Hell bringing the
  creature back (a failed Cha save takes it off the map).

## Wild Shape

`cast_spell {spell: "Wild Shape", caster, beast: "Brown Bear"}`. The token wears the
beast's own sprite at the beast's size (Large 2x2, Huge 3x3, Tiny half a square) while the status
"Wild Shape (Brown Bear)" lasts. A new form replaces the old one; `end_status "Wild Shape (Brown Bear)"` when the
druid changes back. The player's sheet asks them which beast.

## Companions

Place the companion's token first, then use the feature. Tokens named "Brass Hound", "Flame Cannon",
"Bolt Cannon", "Ward Cannon", "Flame Spirit" or "<name> the Eidolon" wear their own sprites. The companion's own moves
use it as `caster`.

A Summoner's eidolon shares the summoner's initiative and acts during the summoner's turn, in any order with them: never
give it its own initiative entry. Without a Bonus Action command it only takes the Dodge action (from level 13 it can
also Dash, Disengage, Help, Hide or Search on its own). The class file has the full revised rules;
its sheet, aspects and levels are in `gm_guide` topic `eidolons`.

## The player's sheet

The player's features have a ▶ that plays them (they pick an option, an element or a beast, then aims). After their weapon
hit lands, the app offers what can ride on it (Sneak Attack, a Cunning Strike, their weapon's mastery): you don't play those
for them.

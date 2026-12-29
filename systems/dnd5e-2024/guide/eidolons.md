# Eidolons (the Summoner's companion)

## The sheet

An Eidolon has its own sheet. Its hit points, AC, attack, saves, senses and features are worked out from its Summoner's
level, Charisma and bond, its form and its aspects, and change by themselves when any of those change. Hit points lost,
uses spent, belongings, notes and the token look stay.

- The player runs their own Eidolon's sheet: hit points, rolls, equipment, aspects. You may change it too. An Eidolon whose
  Summoner you run is yours, like any companion.
- Don't write its worked-out numbers or features with `update_sheet`. Change the aspects with `eidolon`, or type over a
  single number when the story gives it something; typed numbers stay until they are put back.
- `eidolon view` shows its numbers, points, aspects and what it can still take.
- Hand-written sheet of an older game: `eidolon setup` with `sheet` and `master` (the player has a "Set up Eidolon" button on
  their Summoner's sheet).

- Bond Dice: `cast_spell` "Bond Dice", caster the Summoner, target who is healed. The Eidolon: a cord of light ties the
  two and the dice run down it. The Summoner: it winds round them alone. Roll and heal as usual; it changes no HP.
- Bond of the Bulwark, Challenge: when an Eidolon with a sheet hits, the app puts "Challenged" on the creature by itself
  (the player's rolls and your attack steps), shows it on the token, and ends it at the start of the Summoner's next turn or when
  the Eidolon falls. Don't add it. Only when the hit was never
  aimed on the map (the player just rolled and told you), play it: `cast_spell` "Challenge", caster the Eidolon, never the
  Summoner. End it with `end_status` if the Eidolon is dismissed.
  The app also rolls that creature's attacks on anyone else with Disadvantage: `attack` steps, spell
  attacks, and `roll` steps with `attacker` and `target`. Don't add it yourself; `mode: "normal"` leaves it out.
- Face Me (Bulwark, level 7): in `attack` steps and attack spells the app also has the Eidolon strike a challenged
  creature that goes for someone else, before that attack is rolled. A hit turns the attack on the Eidolon. Just aim at
  whom the creature would choose; the answer says where the blow went.

## Aspects

- They are changed after a Long Rest, with 10 minutes in communion. A Long Rest on the Summoner's sheet covers the
  Eidolon and lets its player change them; it closes when they settle them or a fight starts. Don't rest the Eidolon apart.
- For an Eidolon you run: `eidolon set` with the whole list, e.g. `aspects: ["bond-speech", {"id": "sturdy", "rank": 2}]`.
- `unlock` lets the player change them at another time, `lock` closes it. `force: true` goes past points or levels, for a gift or
  a house rule the player agreed to.
- A new level gives points but no free swap: the level-up only adds aspects. `level_up` on a Summoner you run takes
  `eidolon` with the added ones.

## Many Summoners

Every Summoner, the player's or yours, can have an Eidolon with a sheet: one `eidolon setup` each, with `master`. For a rival
or passer-by whose own sheet you don't need, give `summoner: {level, cha, bond}` instead. An npc Eidolon stays hidden.
Where the house rule "Other Summoners in the world" is on, the app rolls strangers and their eidolons (`draw_summoner`) and gives
you the finished `eidolon setup` call.

## A campaign's own aspects and forms

`write_class` with a file of `kind: "eidolon"` adds to or changes the rules for this campaign (or `world`). Only what you
write changes; every other aspect stays as the class has it, and the sheets in play follow at once.

```json
{ "schemaVersion": 1, "id": "ashen-pacts", "name": "Ashen Pacts", "kind": "eidolon", "parent": "summoner",
  "aspects": [
    { "id": "ember-hide", "name": "Ember Hide", "group": "Defensive adaptations", "points": 1, "level": 3,
      "text": "+1 AC. It glows faintly in the dark.", "effects": { "ac": 1 } },
    { "id": "swift", "points": 2 } ],
  "remove": ["mimicry"] }
```

- `effects` it can work out: ac, hp, hpPerLevel, walk, climb, swim, fly, burrow, reach, size, darkvision, sense, passive,
  skill / expertise / save (picked with `choose`), skills, damageType, action. `uses: {max, reset}` makes a counter.
  Anything else goes in `text`, is shown on the sheet, and you apply it by hand.
- `ranks` (times it can be taken), `requires`, `excludes`, `form` (only that form), `utility: true` (utility points pay).
- A new form needs id, name, str, dex, con, speed {walk}, saves, damageType, attack.
- Choices that no longer fit after a change are kept and pointed out; settle them with the player.

# Session zero

## 2e fantasy (ORC): building the character

In step 1, how well they know 2e is what counts (the form asks it); a 5e player needs the three-action
turn, degrees of success, proficiency ranks and the multiple attack penalty explained once, briefly.

In step 3, the optional rules from GM Core that change character building are on the form's House rules page (offer them
yourself only if they skipped it): **Free Archetype** (an extra
archetype feat at every even level), **Automatic Bonus Progression** (no need for +1 weapons and armor to keep up),
and **ancestry paragon**. What they ticked is in your instructions.

Then build the character in this order, and **ask about each choice** (offer two or three that fit their idea,
looked up with `browse_rules` and `lookup_rules`, unless they asked you to choose):

1. **Ancestry and heritage** (Player Core 1 and 2): HP, size, Speed, attribute boosts and flaw, languages,
   senses, the 1st-level ancestry feat. Use the Remaster names.
2. **Background**: two attribute boosts (one from a pair, one free), a trained skill, a Lore and a skill feat.
3. **Class**: all 27 classes are open to them if the library has them; prefer the Remaster version (Player Core 1
   and 2) over legacy. Note the key attribute, the class's HP per level, the initial proficiency ranks (set every
   `_rank` field), class features and the 1st-level class feat. Deity for a cleric or champion (domains,
   favoured weapon, sanctification, edicts and anathema).
4. **Attribute boosts**: the four free boosts at 1st level (each attribute at most once in that set). Attributes are
   modifiers: a boost raises a modifier by 1 (by 1 only as a "partial" step above +4 at later levels).
5. **Skills**: the class's trained skills plus its number + Intelligence modifier; skills from ancestry and
   background that overlap become a free choice.
6. **Spells** for a caster: cantrips, the spells in the repertoire or prepared for the first day, focus spells and
   Focus Points. Put slots on the sheet as `slot` resources by rank and Focus Points as a `focus` resource.
7. **Equipment**: 15 gp (or a class kit). Armor sets `armor_item`, `dex_cap` and `check_penalty`; Strikes go on the
   Actions tab with `attack` formulas like `"dex + martial"`.
8. **Hit Points**: ancestry HP + class HP + Constitution modifier.

Show them the finished sheet and ask them to check it. Give them their first Hero Point when play starts.

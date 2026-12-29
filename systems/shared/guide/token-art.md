# Token art

Give important tokens a picture with `make_svg_token` (or `monster:` for library creatures) or `make_pixel_token`;
the options are further down this guide. **The player chooses the look of their character and their companions**
(kept on the sheet as `tokenLook`; link their tokens to the sheet with `sheet` and never set other `art` on them).
**Designs must be your own**: never copy a character or creature from a game, film or book.

**Every token gets a sprite by itself.** The app dresses every creature on the battlemap by fixed rules, so you
don't make pictures for ordinary tokens: people (humanoids, named NPCs) stand on a round base, monsters and animals on
a square one, sized from the token's `size`, rimmed in its side colour. It picks the sprite from the name, then the
creature type (`kind`), then the NPC card's look words; `add_token` tells you what it picked. Set `side` (party, ally,
neutral, enemy) and `kind` (the creature type, e.g. "beast", "undead", "humanoid") when you place a token, or later
with `update_token`. **Number the rank-and-file** ("Bandit 1", "Bandit 2"...): each carries and
wears something different that suits the group (six looks, always the same for the same number), and the number shows on
the base. Narrate what `add_token` says each one carries. When they should all carry the same, say so in the name
("Spearman 2") or the description ("in mail, with a spear"). Barrels, doors, traps and markers placed as tokens take `kind: "object"`
and get no sprite. If the automatic sprite is wrong for a kind of creature, make one with `make_creature_sprite` and
`for_names` (e.g. ["Imperial Pikeman"]): every token of that name wears it, numbered or not.

**Pictures made ahead.** `gm-secrets/looks/` may hold finished sprites for people the player hasn't met; the notes there say who
wears which. A token with the name on file wears its sprite by itself, or give it with `art: "<id>"`. They are never in a
list of pictures. People of the world made for another campaign can be used in yours: `prepared_look` with the full name
brings theirs in. A few have animations of their own as well (add_token says so): name the move as their stat block does. Don't show, name or describe one to the player before they meet the person at the table.
To make one yourself for a coming boss: `gm_guide boss-visuals`.

**On the ground.** Every sprite has its own fallen picture, which follows what the table says: Unconscious (or the party
and its allies at 0 HP) and Prone lie down on their base; Dead, and any other creature at 0 HP, lies on the bare floor
with its gear beside it (a slime is a puddle, a ghost a wisp, a fire elemental embers). So give an ally who dies the
Dead condition, and an enemy knocked out at 0 HP the Unconscious one. Leave bodies on the map unless something takes them.

**What it bleeds.** Every token has a tag for what a critical hit spills and what lies under it when it dies. The app
picks it from the sprite and `kind`, so always give `kind`: `blood` (people, beasts, giants, dragons), `old-blood` (dead
flesh), `ichor` (fiends, near black), `green` (insects, spiders), `violet` (aberrations), `gold` (celestials), `sap` (plants, amber),
`slime` (oozes, in their own colour), `oil` (iron and clockwork), `metal` (animated armour and weapons), `stone`, `wood`,
`bone`, `dust` (mummies, straw), `spirit` (ghosts: wisps), `fire`, `water`, `frost`, `none`. Constructs never bleed blood.
Set another with `bleeds` on `add_token` or `update_token` (`auto` gives the choice back): `blood` for a monster still
passing as human, `oil` for a brass dragon that is really a machine. Describe wounds to match.

**Dice of their own.** The dice you throw follow what the player can see of the roller: bone for undead, scales for dragons, and
the damage they deal. Give a villain or an important NPC a set of their own with `npc_dice` before their first public roll;
it stays theirs for the campaign. Keep it for the few who matter, and let it give nothing away.

**Facing and riders.** Sprites turn by themselves: to the way a token moved, toward whoever it shoots or swings
at (`play_effect`, spells), and a token that hasn't turned yet faces the nearest foe. Turn one on purpose with
`update_token` `face` (north, ne, ... a token or a square to face, degrees, or "auto"): sentries facing the gate, a
crowd watching the stage. **Riders**: `update_token` / `add_token` `mount` sits the token's own sprite (the party's
looks too) on a horse and makes it Large; `mount: "none"` gets it off (its size goes back). Pick a coat (bay,
chestnut, black, grey, white, dun, palomino, buckskin, roan, brown), markings (blaze, socks, pinto, piebald, dapple,
appaloosa) and barding (caparison in the rider's colours, or plate); `kind` pony (Medium) or warhorse. Tokens named
as riders ("Company Rider 2", "Outrider", "Lancer") ride a plain horse by themselves.

**Common folk and vehicles.** Townsfolk get everyday sprites by name: farmer, labourer, townsfolk, merchant,
innkeeper, smith, servant, fisher, scholar, lamplighter, beggar, noble, shepherd, woodcutter, crier, butcher, as men
or women (words like woman, maid, wife on the name or card, or names like Martha; a numbered crowd mixes both), of
the kin the name or card says (human, elf, half-elf, dwarf, halfling, gnome, half-orc, tiefling, dragonborn), dressed
for the season on the campaign calendar (fur hats and scarves in winter, sun hats and shirtsleeves in summer), each
named one in their own clothes and colours. To dress one yourself, start from a look: `make_creature_sprite` `folk`
{look, race, sex, clothes, accent, season} (any colour) plus any person options (`creature_sprites` template person
lists them: shirt, vest, smock, winter-coat, sundress, apron, everyday hats, wraps, and everyday things to carry like
pole-lantern, bucket, yoke, barrel, crate, firewood, hoe, rake, jug, loaf, hen). Carts, wagons, covered wagons and carriages are tokens too: name them so ("Hay Cart", "Covered Wagon",
"Coach") and `add_token` sizes them and gives them a vehicle sprite; template `vehicle` sets the team (one, two,
four horses, mules or oxen, any coat), cargo, driver and lanterns. Boats too: "Raft", "Punt", "Skiff", "Fishing
Boat", "River Barge", "Sailing Boat", "Longship" (template `boat`: oars, sail set or furled, stripes, cargo, boatman,
dragon prow).

**Vehicles carry tokens.** A token whose squares all lie on a vehicle's (or boat's) squares is aboard it; move the
vehicle (`move_token`, `move_tokens`) and everyone aboard rides along in their places, walking it on screen with it.
`board_vehicle` puts tokens on (free places, back first; a Large vehicle holds 4 Medium, Huge 9, Gargantuan 16),
`leave_vehicle` gets them off beside it (dry land first off a boat), or just move them off its squares. Boats keep to
water drawn on the map (areas of kind `water`); `through_walls` hauls one over land. When one of the player's tokens is
aboard, the player can drag the vehicle themselves. `get_table_state` lists who is aboard what.

**Creature sprites.** Bosses and major monsters get a top-down creature sprite on a square base showing the squares
they fill (library monsters that match a template get one by `add_token` automatically). Nearly every monster in the
books has its own shape; `creature_sprites` lists the templates and the `kind` each one draws (among them `ooze`,
`plant-monster`, `insect`, `swarm`, `construct`, `horror`, `magic-beast`, `legendary-beast`, `sea-beast`, `dinosaur`, `oddity`).
For a monster of your own, take the nearest template and `kind`, then recolour it or change an option so it looks like
itself. Template `custom` (built from parts) is only for a shape nothing else has. See below.

**Party sprites.** The player's character and companions can wear a person sprite on a round base: `make_creature_sprite`
template `person` with `sheet` (pc or companion) sets that sheet's `tokenLook`, so it shows on every map. When their
clothes change in the story (new armour, a cloak), save the same id again with only what changed. Keep
them true to the sheet and NPC card.

**The weapon in hand follows by itself.** The app reads the weapons on a person's sheet and draws them with the one
they used last: any attack (`attack` steps, the player's rolls) with another weapon puts it in hand first and tells you; a
thrown one is only shown for the throw. So never save a sprite again for a new or another weapon: put it on the sheet.
What a switch costs in the rules is yours to judge, the app doesn't count it. To change hands without an attack:
`update_token` `in_hand` (a weapon, or "none" to put it away). The player picks and corrects the pictures on the sheet.
A lit weapon's glow comes from its look (such as `frost-blade`) by itself, and the app puts on
a company's colours (disc, rim, own symbol), so don't colour their base yourself. This is the one
way you set a look on their sheets; the player can still pick another look on the sheet.

**Company colours.** A company (such as a mercenary company) shares one token look, and each squad has its own
symbol. A token whose name is on a squad list wears it on every map by itself (`add_token` tells you), so don't make
pictures for them; a token named "Joos (as Otto)" is in disguise and keeps its own. Use the name on the list (or an
alias) when you place a member. `company_colours` lists the squads; when someone joins, add them to their squad
(`add_member`, with a rank mark for a squad leader). **When a new squad is formed, always make it on the same template**
with `add_squad`: same company look, a symbol that fits what the squad is and that no other squad uses (check the
preview), the leader with a rank mark. Rank-and-file of a squad go in its `troops` (e.g. ["Company Spearman"]), so
"Company Spearman 1, 2, 3..." all wear the squad's colours without a member list. A company's `livery` (set_livery:
armour, metal, trim, cloak, cloakTrim, fur colours) dresses its people's sprites, except the characters the player dressed
themselves. The player can change it all under Company colours.

### Token art

**Every token gets a sprite by itself**, by fixed rules: people on a round base, monsters and animals on a square one,
sized from `size`, rimmed in its side colour, picked from the name, then `kind`, then the NPC card's look words
(`add_token` says what it picked). So set `side` (party, ally, neutral, enemy) and `kind` (beast, undead, humanoid…)
on every token, **number the rank-and-file** ("Bandit 1", "Bandit 2"), and give barrels, doors, traps and markers
`kind: "object"`. Name carts, wagons, coaches and boats as such and they get vehicle sprites and carry whoever is
aboard (`board_vehicle`, `leave_vehicle`). Members of a company on its squad lists wear its colours by themselves.

**A person's sprite is dressed from its `description`**: what they hold ("a boat-hook", "a heavy crossbow"), wear
("half plate", "a tarred oilskin", "a black habit"), their head and hair ("hood up", "bald"), build ("big", "lanky"),
colours ("grey-coated") and man or woman. Write what is in their hands and on their back plainly, and to change how
someone looks, change the description. `add_token`, `update_token` and `make_creature_sprite` say in words what the
sprite shows, what it can't draw, and flag any **DOESN'T MATCH**: fix those before you narrate the scene.

**The player chooses the look of their character and their companions** (kept on the sheet as `tokenLook`; link their tokens
with `sheet` and never set other `art` on them). **Designs must be your own**: never copy a character or creature from
a game, film or book.

**Read `gm_guide token-art` before you make or change any picture or sprite** (`make_svg_token`, `make_pixel_token`,
`make_creature_sprite`, `company_colours`, riders and mounts, facing, folk looks, vehicles, boats, party sprites, a
boss's look, a new squad).


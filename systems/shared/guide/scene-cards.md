# Scene cards: drawing the picture, and shops

`write_scene_card` takes: `name`, `subtitle`, `mood`, `art`, `npcs` (NPC card ids; only revealed cards show),
`things`, `ambience`, `music`, `shop`, `gmNotes` (never shown). Fields you give replace the card's; the rest stay.

The picture is a recipe in words, not code. The app draws it: you never give positions or sizes.

- `layout` picks the camera. Streets (street, market, gate, docks) are seen down the road with houses on both sides; a
  courtyard is a wide yard with one long building across its far end and low wings or a wall at its sides (castle, inn,
  stable and training yards: use it, not a street, for any walled yard; `flavour: "military"` sets out dummies and a rack);
  rooms (tavern-inside, shop-inside, temple-inside, hall, house-inside, cellar, cave-inside; house-inside is a plain
  small room in a home, for bedrooms, kitchens and offices: furnished as a home until you give any furniture of its own) are seen from the doorway, with a back
  wall, two side walls, a floor and a ceiling (a cellar is low and vaulted, a cave is rough rock with a passage on);
  open land (forest-clearing, camp, cave-mouth, bridge, pass, shore, marsh, fields, graveyard, blank, and the country
  places vineyard, orchard, hop-garden, flower-fields, farmyard, pasture, water-mill, village-green) has near, middle
  and far ground; `deck` stands on a ship's deck looking to the bow, with the sea round it. Pick the layout nearest the
  place: each comes with its own things (a pass has cliffs and a road, a graveyard headstones, a wall and a chapel), so
  a short recipe is often enough.
- **A famous place of this world** (`layout: "landmark"` with `place`): a picture made by hand for that one place, such as a
  capital seen from a height, its great square or its opera house. Only some worlds have them. When the name or the words of
  a card fit one, the app's answer names it: use it instead of building the place from parts. It follows the hour, the
  weather and `damage` like every picture. Give only what is special today: `crowd`, or a few small things on the ground in
  front (a cart, a lantern, a stall). In an arena `crowd` fills the seats, at a counter it stands in line; a `crowd` part puts people on the ground. An unknown `place` gives you the list of what this world has.
- **Fire, war and ruin.** `damage` says in one word what has happened to the whole place, houses, furniture, trees, fields,
  floors and sky together:
  - `burning`: flames from roofs, doors and windows, carts and trees alight, black smoke. Best at night.
  - `burnt`: a few hours or days ago. Black walls, bare rafters, embers, thin smoke, charred furniture, a smoky sky.
  - `burnt-long-ago`: years back. Grey charred timbers, lone chimneys, weeds, clear air.
  - `damaged`: a raid, a riot or a storm. Holes in roofs and walls, boarded windows, things knocked over or smashed; most still stands.
  - `destroyed`: a sack, a siege or a dragon. Fallen walls, heaps of rubble, everything in pieces.
  - `ruined`: left for many years. Roofless, mossy and overgrown (`ruined: true` says the same).

  It works on every layout, indoors too: a room gets sooty walls and a hole in its ceiling, a ship a burning or ragged sail,
  a wood burns or stands black. No two houses suffer alike. The same card keeps its houses, so give a place its `damage`
  when it happens, and later change `burning` to `burnt`. Lamps are out and the app's crowds are gone: add what the words need.
  In a place that is only `damaged`, a forge, hearth, brazier, oven or campfire of yours still burns; `lit: false` puts it out.
- **How big a room is.** `size` for every indoor layout: `tiny` (a cell, a closet: 10 ft), `small` (a study, a bedroom, a guard
  room: 17 ft), `medium` (the layout's usual size: leave it out), `large` (a great hall, 60 x 90 ft, 33 ft high; a tavern or a shop
  less) or `huge` (a cathedral, a dwarven hall, 105 x 190 ft). When you know the room, give feet: `"40 x 80 ft"` (width x length) or
  `"40 x 80 x 30 ft"` (and height). Whenever the words call a room cramped, big or vast, or the map or the book gives its measures,
  say it here: otherwise it is drawn at its usual size. Things keep their real size, so a huge room needs more of them (`count`, `row`)
  and shows them small; a tiny one holds a bed and a bucket. The app reads "The Great Hall" in a card's name, not in its mood.
- **Building and mending.** `works` says how far builders have come with the whole place, or on one part how far with that one
  building. Every kind of building shows it in its own way: houses of every region, towers, churches, the great buildings of the
  east, barns, mills, gatehouses, wells, castle walls, bridges and rooms.
  - `foundations`: trenches, low footings, pegs and lines. `half-built`: a timber frame or rising walls in scaffolding.
  - `roofing`: walls up, rafters half tiled, empty window frames. `nearly-done`: a last patch of roof, a little scaffolding.
  - `repairs`: an old building being mended: new tiles and stones, boarded windows, props, scaffolding on one side.
  - `abandoned`: begun and given up years ago, grey timber and weeds.
  In a whole place the houses are not all as far along. With `damage` as well it is a place being rebuilt: some houses still lie as
  the fire left them. Move it on by a stage as the campaign's weeks go by. `materials` (stone, brick, timber, tiles, sand, mortar,
  poles) is a builder's heap; `crane`, `scaffold` and `barrow` go well with it.
- **An open roof.** `roof` in a room: `hole`, `half` (one half gone) or `gone` (open to the sky). `damage` alone opens a roof only sometimes,
  so give `roof` whenever the words say so. It goes with any `damage`, or with none.
- **One thing only**: a part can have its own `damage` (or the word in its `style`: `"burning thatch"`, `"broken"`), such as one house on
  fire in a whole street, or one smashed cart. A fallen statue loses its head, a cart its wheel, a tent comes down. Stone does not burn, only blackens.
  A `destroyed` bridge has lost its middle, so nobody crosses it and nothing stands on it.
- **What lies about** where fire or war has been: `fire` (a blaze on open ground: small, great, or a colour), `rubble` (stone, brick,
  timber, tiles; small or great), `wreckage` (charred beams; `fresh` for unburnt, `old` for grey, `roof` for a fallen roof frame), `chimney` (a lone one, all
  that is left of a house; `broken`), `broken-wall` (with a window; `door`, `corner`, `low`; add stone or brick), `crater`
  (small, great; it glows unless `lit: false`), `battle-remains` (arrows, shields, spears, a fallen standard in `color`; `arrows` alone).
  `ground` can be ash, scorched or embers.
- **What sort of place.** `wealth` (poor, plain, rich) and `flavour` (harbour, country, city, military, scholarly,
  holy, hunting, arcane, shady) pick its walls, furniture, lamps and what hangs about: a poor harbour tavern has nets,
  a lifebuoy and patched boards, a rich city one panelling, chandeliers and curtains. The app also reads the name
  ("The Drowned Rat", "Guild Hall"), but say it when you know.
- **How houses are built here.** `houses` sets it for the whole picture: `timber` (the default: timbered fronts on a stone
  foot), `brick` (tall red brick, white sash windows, pale corner stones, creeper: rich counties, northern ports),
  `townhouse` (plaster with dark red beams, upper storeys leaning out, steep red roofs, flower boxes: old trading towns),
  `patterned` (grey timbers filled with patterned brick on rough stone: farming country, river towns) or `stone` (pale
  stone, round arches, slate roofs: mountains, the south, abbey towns). **Pick one for each region, write it in your world
  notes, and use it on every card there**, so that a new land looks new. Leave old cards as they are. A foreign
  merchant's house can differ: give that `building` one of these as its `style`.
- **Lands of the east.** `houses` can also be `chinese` (white walls and red galleries under curling tiled roofs), `japanese`
  (dark timber, paper screens, thatch) or `indian` (painted plaster, carved balconies, domes). That one word changes the
  whole place: houses, towers, gates, castle walls, stalls, lanterns, wells, shrines, bells, pillars, doors, windows, trees and the
  insides of rooms (lattices and red posts; screens and straw mats; niches and patterned floors). Any one of those things can be of a land elsewhere: `"japanese"`, `"chinese paper"` in its `style`.
  - *Great buildings*, as the `style` of a `building`: chinese palace, temple, pagoda, teahouse, `dragon temple`, `lantern
    tower`; japanese castle, temple, shrine, pagoda, bathhouse, `turtle shrine`, `spirit tree` (a shrine in a giant tree); indian palace, temple,
    stupa, gopuram, mausoleum, `lotus palace`, `elephant temple`, `serpent temple`. In such a region `"temple"` is enough.
  - `floating` before any of them hangs it in the sky on a rock of its own, over mist: `"floating chinese temple"`. The
    fantastical ones are wonders: one in a region, and worth a journey.
  - `gateway` (paifang, torii, torana, moon gate) stands over the road, `text` is the board on a paifang; `pavilion`
    (chinese, japanese, indian); `guardian`, a stone beast on a block (lion, fox, elephant, serpent, dragon, tortoise): one at left and
    one at right guard a gate or a stair; `incense` (open, roofed). A `bell` of style `gong` is a gong.
- **Churches.** A `building` of style `church` (plain walls, square tower, tall spire) or `abbey` (long stone church with
  three towers). In open land it stands at the back so its spire fits; in a street put it at centre, where it closes
  the far end.
- **A place stays itself.** Its houses, doors, walls and arrangement come from the card's id, so two taverns differ and
  one tavern never changes by itself. Keep one card per place and show it again when the party comes back.
- **The picture follows the clock and the weather.** An outdoor card shown at night is a night picture, in today's
  weather, without a word from you. Move the clock with `pass_time` (`time`, and `weather` when it changes; weather
  alone takes no time) or `travel`; never rewrite a card because night fell or the rain stopped. The `time` and
  `weather` in the recipe count only until the campaign has a time and weather of its own. `hold: true` keeps them for
  good (a vision, a memory, a place where it is always dusk).
- `time`: dawn, day, dusk, night. Dusk and night are dark except round lamps, candles, fires and lit windows, so light
  the place the way it would be lit. `weather`: clear, heat, wind, cloudy, overcast, light rain, rain, heavy rain, storm,
  fog, snow; each has skies of its own. On the player's screen rain, snow, mist, smoke and fires move, leaves blow in the wind,
  a storm has lightning and lamps flicker by themselves: nothing to do for it, but a lit `campfire`, `hearth` or `smoke`
  earns its place.
- **The sky is never the same two days running.** The day decides its clouds and colours, so every place on one day shares
  a sky. The moon goes by the campaign's calendar: new, and not there at all, as each month begins, full in the middle of
  the month, and waning to its end. (In a year without months it is new as each season begins, with three moons to a
  season.) `calendar` says how it stands today: let your words agree with it.
- **`air`** is how clean and how dark the sky is: `wild` (deep colours, thousands of stars, the milky way), `country`,
  `town`, `city` (haze by day, few stars and an orange glow at night, chimney smoke), `smoky` (great fires, foundries, a
  burning town, a volcano: brown sky, red sun, falling ash), `dusty` (deserts, quarries, a dry road). It is chosen
  by the sort of place; give it when the place is out of the ordinary, such as a city with no lamps lit.
- **A sky you ask for**, as parts: `clouds` with style heaps, towers, streaks, ripples, bands, broken, sheet, torn, shelf,
  pouches, low or none; `stars` with style milky way, falling, shower, comet or aurora; `moon` with style full, gibbous,
  half, crescent, old, red or big; `sun` with style eclipse. `light rain` with a `sun` part has a rainbow. Keep a comet, a
  red moon or an eclipse for an omen that matters.
  Leave `palette.sky` out as a rule: a blue or grey one only tints the sky, a strange one (green, blood red) rules it.
- `crowd`: none, thin, busy or packed. **Individual people are never drawn** (the player's choice): the NPCs present go in
  `npcs`, and a crowd shows as soft, faceless shapes. A `crowd` part puts a group in one spot (`count` people).
- `parts`: `{part, side, depth, at, facing, arrange, color, color2, style, count, text, lit, edge, damage, works}`. `side` is left, centre or right; `depth`
  is front, middle or back. Every part has its real size (a door is 2 m, a table 0.8 m), so things further back come
  out smaller by themselves.
- **`at` ties a thing to another part of the picture**: `"on cart"`, `"beside building"`, `"behind tent"`, `"in front of
  hearth"`. Use it whenever the words put two things together: a lantern on the table, sacks on the cart, a tree behind
  the house, a chest in front of the fireplace. The other part must be in the picture (yours or the layout's); leave out
  `side` and `depth` and it goes where the other one is. Tables, counters, desks, altars, chests, crates, barrels, carts
  and stalls can hold things, as long as they fit: what is too big for its top stands beside it.
- **`facing`** turns a thing: `us`, `away`, `left`, `right`, `half left`, `half right`, `back left`, `back right` (a cart or
  a boat faces the way it goes). Leave it out most of the time: things turn by themselves, backs to the wall, stalls to
  the street, chairs to the table, tents to the fire, each a little its own way. Use it when it tells something: a
  statue that has turned away, a cart leaving. Style `overturned` or `fallen` knocks over barrels, tables, chairs,
  benches, carts, statues, signposts and the like: the signs of a fight.
- **On, across, around.** `"on road"` stands things on the road (several of them scattered along it), `"across road"` in a
  line from side to side (a roadblock, a row of marker stones; in a street, across the street), `"around campfire"` in a
  ring round it.
- **`arrange`** says how several of a part stand together: `row`, `ring` or `scattered`, with `count` (1 to 24). It works
  for anything that stands on the ground: a stone circle is `{"part": "stone", "style": "boulder", "arrange": "ring",
  "count": 9}`, a mushroom ring `{"part": "mushrooms", "arrange": "ring", "count": 12}`.
- **`ground`** is a patch of another kind of ground: style frost, snow, grass, mud, leaves, sand, ash, scorched or embers, `color` for its own
  shade. Give a `side` and a `depth` for one part of the picture; leave out the side and it goes right across, leave out
  the depth and it runs from front to back. `edge: "sharp"` ends it in a neat line, `"soft"` (the default) fades out. Use
  two for two kinds of ground: frost in front with a sharp edge, long grass behind it. Frost, snow and leaves lie on the
  road too. `weather: "snow"` and the palette's ground still cover the whole place.
- **Doorways stay clear** by themselves: whatever you ask for steps aside from a house's front door. To block a door on
  purpose, add a `door` and say so: `{"part": "crate", "at": "in front of door"}`.
- **`sacks`**: `count` is how many sacks (1 is a single one), three to a pile. Without a count it is a pile of three, or
  one where there is only room for one.
- **`stone`** is one single stone, and `count` is exact: style loaf (small), knee-high (the default) or boulder, with a
  `color`. `rocks` stays a heap of three.
- **Plants**: `flowers`, `tall-grass`, `mushrooms`, `ferns` and `bushes` grow over the side and depth you give (no side:
  right across; `at: "beside well"`: round it). Style thin or thick, and a `color` (petals, caps, leaves). With a `count`
  or `arrange` they are single plants.
- **Trees** can be `frosted` or `snowy`, alone or with a kind: `"frosted bare"`, `"snowy pine"`, `"frosted round"`. `color`
  is the leaves, `color2` the trunk; on a bare tree `color` is the trunk. Your trees take the place of the layout's on
  their side, and the faint woods behind make room for them.
- **Planted trees** are a `tree` (or `orchard`) with its name as the style: apple, pear, cherry, plum, peach, almond, olive,
  orange, lemon, pomegranate, walnut, mulberry, cypress, poplar, willow, palm, birch, maple (red), ginkgo, wisteria, bamboo, banyan, mango. Add a season: `"cherry blossom"`,
  `"walnut autumn"`, `"pear bare"`, `"apple green"` (no fruit yet); without one they bear fruit.
- **`orchard`** is a whole planting in rows: `{"part": "orchard", "style": "olive"}`. Leave out side and depth and it fills the
  picture round everything else; `facing` turns its rows, `count` thins it.
- **Vineyards, orchards, hop gardens and flower fields** grow what the card's name says, in its season ("The Lemon Terraces",
  "Cherry Orchard in Blossom", "Autumn Vineyard"). To choose another crop for the layout's own fields add one with no side
  or depth: `{"part": "crops", "style": "lavender"}`.
- **Shadows** fall away from the sun or the moon by themselves (long at dawn and dusk, none under cloud), so put the `sun`
  or `moon` on the side you want. `shadows: "toward"` turns them round, toward the light, and `"none"` takes them away: a
  clue for a sharp eye. Use those only when something is truly wrong with the place.
- **The app finds everything a real, free spot** of its size near where you asked: never in a wall, a cliff, a house, a
  fireplace, water or another thing, and seldom hiding one. What has no room is left out, and so are outdoor things in a
  room (a tree, a cart, a tent). The answer tells you what was moved and what was left out.
- **It uses common sense too**: benches, wells and notice boards keep room before them, the middle of a street stays
  open, doors can be used, and goods (barrels, crates, sacks, kegs, baskets) stand together by a wall or a house; a `row`
  at left or right runs along the wall. To break a rule on purpose, say it: side centre, `"across road"`, `"in front of
  door"`, `arrange: "scattered"`.
- Things on walls (door, window, arch, hallway, sign, banner, awning, shelf; in a room also hearth and rack) go on a wall: in a
  room, left and right are the side walls and centre is the back wall; in a street, left and right are the houses on
  that side and centre is the far end of the street. In the open they go on the nearest building.
- Several things in the same spot are spread out along it. More than six in one spot is crowded: use another depth
  or side.
- A layout is a starting picture: a kind of part you add **replaces** the layout's parts of that kind (your shelves
  instead of its shelves), except buildings, which are added, and trees, which replace the layout's on their side. In a street, a building or tower at left or
  right sets the house on that side at that depth (its colour, roof style); at centre it stands at the far end.
- **Hills and forts (open land).** A `knoll` is a broad hill (style low, or high; it sits further off than other
  things). Style `terraced` cuts it into steps behind dry walls, `"terraced vines"` (or `"terraced bare vines"`) plants them. Everything at the knoll's depth stands on it: at the knoll's side on its top (or its front slope when
  there is a fort), at the other sides on its flanks. A `wall` in open land is a fort: on the knoll's depth (or with
  style ring) it is a ring of curtain walls turned a little to the eye, otherwise one long curtain across. At the
  wall's side and depth, a `gatehouse` (or the first `building`) is the gatehouse, more buildings are the roofs inside, a `door` or `arch`
  is the gate, `banner`s hang on the gatehouse (each colour once), and `ditch` runs round its foot. `tower`s at the
  wall's depth join it (a ring puts them on the corners; `count` says how many, 4 if you give none; style cone gives
  them roofs; on a curtain they stand at their own side). A `road` at centre climbs the knoll to the gate.
- **A `road` in open land** leads on into the background by itself: off to one side, winding to the horizon, into the woods,
  round or over the hills, up to a pass, or to the gate of a wall. It suits the land (add `hills` or `mountains` for more
  of a rise) and what stands there. When the story says where it goes, give a style: `left`, `right`, `straight`,
  `winding`, `fork`, `crossroads`, `over the hill`, `up the hill`, `round the hill`, `mountain pass`, with a side if it
  matters (`"up the hill right"`).
- **Water.** `water` style river (the default, across the view; front, middle or back says how near), lake (to a far
  shore), sea (to the horizon), marsh (pools and reeds) or pond. Boats float on the first water. A river bends its
  own way; `facing: "away"` lets it run off into the distance.
- **A `bridge`** (stone arches, or style timber or rope) always gets its river and its road, even if you name neither.
  `facing` says how it is seen: `left` or `right` from the side, arches and all; `half left` or `half right` at a slant;
  `us` from the road, with the river passing underneath. Leave it out and the app picks. Things can stand on it
  (`"at": "on bridge"`).
- Houses, towers, churches, fences, hedges, ditches, fields and cliffs in open land take `facing` too. For a fence `left`
  or `right` is one that runs away from us, as along a lane; `half left` a slanting one.
- A `cliff` at left or right runs away along that side (a gorge or pass); at centre it is a rock face across the view.
  `grave` is a headstone (style cross; use `count`), `crops` a field in rows (style wheat, barley, flax,
  poppies, green, cabbage, vines, bush vines, pergola vines (overhead), hops, lavender, sunflowers, pumpkins, fallow; `arrange: "row"` makes rows that run
  away from us along that side, `"autumn vines"` turn red and gold; `"bare vines"` in winter, `"bare vines, one green"` for one row still in leaf). A `pillar` in open land is a standing stone (style column for a real column, post for a waymarker).
- **`hallway`** is an opening in a room's wall with the passage behind it, on the back wall (centre) or a side wall. Style:
  `straight` (the default), `left`, `right`, `split`, `cross` (openings at both sides), `door` (ends in a door), `doors`
  (doors along it), `stairs` (climbs) or `window`. Words can be joined: `"left doors"`, `"dark split"`, `"straight gate"`
  (iron bars), `"arched"`, `"square"`. Torches light it unless it is `dark` or `lit: false`; `color` is its doors, `color2`
  a runner on its floor.
- **Guard houses at a gate.** In the `gate` layout, at a fort's wall or by a `gatehouse`, a `guard-house` is built onto the gate
  by itself, clear of the way through: a lean-to room beside the arch (the default), a round `turret`, or a `sentry box`. For a
  guard room on top say `"at": "on gatehouse"` (or style `room on top`, or `stone room on top`). Side left or right picks the
  side of the gate; two make a pair. A `gatehouse` stands by itself in open land (over the road, `facing` any way, one side
  or the back in view), is the gate of a fort's `wall`, and closes the far end of a street or courtyard. `color` is its
  stone, `color2` its shield.
- **The top of `stairs`** in a room always has a landing and an opening: a short hallway by itself, or what you put there:
  `{"part": "hallway", "at": "top of stairs", "style": "left"}`, or a `door` or `arch` with the same `at`. Without stairs
  in the picture they are added. Stairs at the back lead to the back wall, further forward to the side wall they climb
  along. Style `plain` on the stairs leaves their top bare.
- **Things for common places.** Indoors: `bed` (along the wall at left or right), `chest`, `desk` (papers, book and
  ink), `throne` (on a dais), `stairs` (climbing along a side wall), `cage` (a cell or a beast's cage), `forge` (glows
  unless `lit: false`) and `anvil`. Outdoors: `haystack`, `signpost`, `gallows`, `windmill`. For training: `dummy`, a man
  of straw on a post (style `post` for a thick practice post, `target` for an archery butt).
- **Things of a town** (the styles in brackets; the first is what you get without one). Streets, markets, gates, yards,
  docks and rooms set out a few of these by themselves, fewer the more you ask for.
  - *Fire and light:* `brazier` (basket, bowl, tripod, cresset on a tall pole, hanging, dragon), `torch` (on a wall),
    `candelabra` (iron, gold), `crystal` (cluster, floating, lamp), `portal`. Fire can burn in another colour: say blue,
    green, purple, red or white in the style (`"blue tripod"`), or give `color2`.
  - *The watch:* `guard-house` (post, room, turret, sentry box, lookout), `gatehouse` (plain, guard room), `barricade` (spikes, planks), `armour-stand` (plate, mail),
    `pillory` (pillory, stocks).
  - *Seats:* `seating` is a table with its chairs (round, long, barrel, game), for outside an inn as well as inside;
    `chair` (wooden, stool, armchair).
  - *Shops:* a `sign` with a trade as its `style` hangs from an iron arm with that picture on it: tankard, bread, anvil,
    sword, shield, bow, boot, scissors, hat, fish, cheese, potion, mortar, candle, book, quill, bed, key, gem, scales,
    lute, mask, anchor, eye, moon, star, sun, dragon, stag, crown, rose, skull and more; with `text` it is a name board.
    `shopfront` is an open shop window with its counter. A `stall`, `shopfront`, `barrow` or `basket` sells what its
    `style` says: fruit, vegetables, bread, fish, meat, cheese, potions, cloth, pottery, books, scrolls, weapons, tools,
    flowers, herbs, spices, jewellery, furs, masks, lamps, candles, boots, hats, toys.
  - *Streets and yards:* `notice-board`, `planter` (tub, box, urn, tree, herbs), `trough`, `hitching-post`, `pump`,
    `shrine`, `sundial`, `bell`, `dovecote`, `beehive`, `bollard`, `grate`, `rubbish`, `woodpile` (logs, chopping block),
    `pet` (cat, dog, hens, geese, ducks), `scaffold`, `stage` (platform, puppet booth), `carriage` (coach, wagon, vardo, sedan), `barrow`
    (wheelbarrow, handcart), `crane` and `anchor` for docks.
  - *Work:* `workbench` (carpenter, tailor, alchemist, merchant, butcher, potter), `kegs` (stacked, tapped), `pottery`
    (jars, amphora), `grindstone`, `loom`, `cauldron` (tripod, squat), `oven`, `vat` (dye, tan), `lectern`, `curio`
    (globe, telescope, harp, mirror, orrery).
  - *Farm and country:* `barn` (barn, shed, granary, stone hut, shepherd's hut on wheels), `watermill` (put water by it), `coop`,
    `pigsty`, `pen` (hurdles, stone; add the beasts: `"stone goats"`, `"empty"`), `farm-gate` (closed, open, stile; it finds its fence, and
    the road through it), `wine-press` (screw, treading, cider), `ladder` (for picking, with a basket: `"cherries"`), `scarecrow`,
    `plough` (plough, harrow), `churn` (butter, pails), `drying-rack` (hay, herbs, flax, tobacco), `sheaves`, `hay-rack`, `pergola`
    (vine, roses, wisteria), `milestone` (stone, cross, cairn), `log` (fallen, stump). Hens, geese and ducks are a `pet` with that style.
    A `basket` or `barrow` can hold one fruit: apples, pears, cherries, plums, grapes, oranges, lemons, olives, nuts.
  - *Over the street:* `bunting` (flags, lanterns, garland), `washing-line`, `overpass` (timber, stone) go from house to
    house in a street, market or yard, over people's heads.
  - A `statue` can be a robed figure, knight, rider, lion, dragon or obelisk.
- **Animals** are drawn like crowds: a `herd` is a group of soft, faceless beasts, never one detailed animal. Style
  sheep, goats, cattle, horses, pigs or deer; `count` says how many (8 if you give none). A rider or a named beast
  goes in the card's words, not the picture.
- A `kiln` (lime or charcoal kiln) smokes by itself. `smoke` rises from the kiln, campfire, building or tower on its
  side, or from its own spot when there is none there.

Parts: hills, mountains, building, tower, tree, counter, shelf, barrel, crate, table, hearth, lantern, banner, sign,
window, door, arch, pillar, candle, stall, fountain, boat, water, road, fence, tent, campfire, rocks, cave, statue,
altar, moon, sun, stars, clouds, smoke, rug, cart, wall, floor, awning, rack, bench, well, sacks, steps, crowd,
knoll, kiln, ditch, cliff, bridge, grave, crops, bed, chest, desk, throne, anvil, forge, cage, stairs, hallway, gallows,
haystack, signpost, windmill, dummy, herd, gatehouse, ground, stone, flowers, tall-grass, mushrooms, ferns, bushes, orchard,
fire, rubble, wreckage, chimney, broken-wall, crater, battle-remains, materials, and the things of a town and of the country above.
Styles: building/tower roof gable, flat, cone, dome, battlement; tree round, pine, bare (and frosted or snowy); stone loaf, knee-high, boulder; dummy straw, post, target; ground frost, snow, grass, mud, leaves, sand, ash, scorched, embers; plants thin, thick; shelf bottles, books, goods,
weapons; rack weapons, spears, shields, nets, hides, fish; fence rail, palisade, stone, hedge; any part burning, burnt, burnt long ago, damaged, destroyed, ruined; building brick, townhouse, patterned, stone, church, abbey; window arched. `count` repeats a
part in its spot (barrels, crates, trees, windows, lanterns, candles, tables...). `lit: false` puts out a lamp, fire
or window; `lit: true` lights one by day. Candles stand on the nearest table, counter, altar or chest, or on an iron stand. `color` is a part's
main colour (a stall's cloth, a door, a banner); `palette` {sky, ground, wall, wood} recolours the whole place.

A smithy yard at dusk, as an example:

```json
{"layout": "blank", "time": "dusk", "weather": "clear", "crowd": "none", "parts": [
  {"part": "building", "side": "left", "depth": "middle", "style": "gable"},
  {"part": "sign", "side": "left", "depth": "middle", "text": "The Anvil"},
  {"part": "door", "side": "left", "depth": "middle"},
  {"part": "fence", "side": "right", "depth": "back", "style": "rail"},
  {"part": "rack", "side": "right", "depth": "middle", "style": "weapons"},
  {"part": "barrel", "at": "beside building", "count": 2},
  {"part": "campfire", "side": "centre", "depth": "front"}]}
```

A walled company headquarters on a hill, with a lime kiln and tents on its west flank:

```json
{"layout": "blank", "time": "day", "parts": [
  {"part": "knoll", "side": "centre", "depth": "middle"},
  {"part": "wall", "side": "centre", "depth": "middle"},
  {"part": "tower", "side": "centre", "depth": "middle", "count": 4},
  {"part": "building", "side": "centre", "depth": "middle"},
  {"part": "building", "side": "centre", "depth": "middle"},
  {"part": "banner", "side": "centre", "depth": "middle", "color": "#18181c", "color2": "#c9a640"},
  {"part": "ditch", "side": "centre", "depth": "middle"},
  {"part": "kiln", "side": "left", "depth": "middle"},
  {"part": "tent", "side": "left", "depth": "middle", "count": 3},
  {"part": "road", "side": "centre"}]}
```

A noisy tavern at night: `{"layout": "tavern-inside", "time": "night", "crowd": "busy"}` is a whole picture already.

`write_scene_card` sends back a preview and **picture notes** (things left out, hidden or crowded), and
separately what was **moved to a real spot**: nothing to fix there, but describe those things where they are. Before you
show a card:

1. Fix every picture note and write the card again.
2. Read the words check: things the mood or list names that the picture lacks. Add what should be in view; leave it
   when it is out of sight or only spoken of. It never holds a card back.
3. Look at the preview. Is everything the mood and things name in it? Does it read at a glance?
4. When the player says a picture looks wrong, `look` at it first (`what: "card"`), then change the words (a side, a depth,
   a style, the time or the lighting) and `look` again before you say it is fixed. Old cards that still give x, y, w
   and h are read as a side and a depth; when you touch one, write it with words instead.

A shop: `{"name": "Hollin's wares", "wares": [{"name": "Arrows", "price": "1 gp", "bundle": 20, "ammo": "Arrows"},
{"name": "Rope (50 feet)", "price": "1 gp", "stock": 4, "weight": 5}]}`. Use the real prices from the rules (check
with `lookup_rules`). Magic items for sale come only from `draw_magic_items for: "shop"` (with the settlement size),
at the prices it gives, stock 1. `stock` left out means plenty; `bundle` is units per purchase; `ammo` adds to that resource on
the player's sheet instead of the inventory; `hidden: true` keeps a ware back until you unhide it. The player buys straight onto
their sheet: the app pays with their coins (making change), adds the item, lowers the stock, and you hear about it
("The player buys 20 Arrows for 1 gp at Hollin's wares..."). It refuses if they can't afford it. A shop that also buys has
`"buys": {"rate": 0.5, "wants": ["weapons", "armour"], "note": "Pays half for arms, nothing for the rest."}`: `wants`
takes inventory headings (weapons, armour, ammunition, gear, clothing, valuables) or words from a name, and leaving it
out means anything. The player then sells their ordinary things themselves, and Undo takes a sale back; magic, odd or unpriced
things come to you as a question.

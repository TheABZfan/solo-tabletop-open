# Drawing and generating battle maps

## Map recipes

A scene's `map` is a list of shapes drawn in order (later ones on top):

- `rect` `{from, to}`: squares, inclusive. `"from": "B2", "to": "S12"` covers columns B–S, rows 2–12.
- `circle` `{center, radius}`: centre of a square, radius in squares.
- `polygon` `{points}`: grid **corners**. `"C4"` means the top-left corner of square C4; use one past
  the last square for far edges (on a 24 × 16 map the bottom-right corner is `"Y17"`).
- `line` `{points, width?}`: a wall along corners, default 0.2 squares thick.
- `door` `{cell, side, open?, locked?, style?, span?}`: on edge `n`, `e`, `s` or `w` of a square; and `window` with the same
  fields (`side` faces out of the building). See "Doors, windows and trapdoors" below.
- `label` `{cell, text, size?, color?}`.
- `light` `{cell, bright, dim, color?}`: a torch, brazier or glowing pool; radii in feet (dim is the extra
  ring beyond bright). Lights matter in `dark` fog scenes.
- `object` `{cell, what, w?, h?, rotate?, color?, blocks?, to?, label?, exact?}`: furniture and dressing drawn by the
  app, `cell` the top-left square of its footprint. `what`: see "Objects" below. Pillars, statues, stalagmites, boulders, haystacks, tents,
  bookcases, standing stones, carriages, rock spires and tree trunks block sight (`blocks` overrides). `rotate` in degrees (90 = turned a quarter
  clockwise). Stairs, ladders and trapdoors take `to: {scene, cell}` (and a `label` like "Down to the crypt"):
  the player can take them themselves when their token stands next to them and no fight is on.
  An object you put in a wall, a doorway, water, a drop or another object goes to the nearest free square on the same side
  of the wall, its light with it, and the answer tells you which and where: describe it there. `exact: true` keeps it
  where you say (a barricade in a doorway, a statue half in the wall). What was on the map before is never moved.
- Points of polygons and lines can also be `[x, y]` in squares (`[2.5, 3.25]`) for shapes between corners.
  Lines take `style`: wall (dressed stone), rough (cave rock), timber, logs (a log cabin), battlement, ruined (broken down),
  drystone (3 ft), palisade, hedge, cliff, canvas (tent sides), fence, iron-fence, chain, rope, railing (3 ft). It is how
  it's drawn; sight follows `kind`, and fences, chains and ropes are `kind: "prop"` so they don't block. `fill` is its material.
- `bridge` `{from, to, width?, style?}`: see "Bridges" below.
- **Low walls:** a wall, hedge or fence of 5 ft or less doesn't block sight, for the player or for you, but still stops
  walking. It is drawn low, and pointing at it says "Low wall, 3 ft: you can see over it". Always give a low wall its
  `height`; without one, a wall counts as 15 ft and hides everything behind it.
- Heights for line of sight: walls, doors and objects take `height` (feet); floor areas (`rect`, `polygon`,
  `circle`) take `elevation` (feet) for raised ground creatures stand on, e.g.
  `{ "type": "rect", "from": "AK35", "to": "AM37", "kind": "floor", "fill": "stone", "elevation": 25 }` for a tower top.
- Doors take `secret: true`: the player sees plain wall there until you reveal it (`set_door reveal: true`, or a
  `door` step with `reveal`), and they can't open it. Opening it reveals it too.

Each shape can have `kind` (`floor`, `wall`, `water`, `difficult`, `hazard`, `prop`, `void`), `fill`, `opacity`, and a
private `note`. The scene's `background` is a fill too.

## Materials and colours

`fill` works on floors, on walls (`line`) and on stone objects (boulder, rocks, stone, rubble, stalagmite, pillar, statue, altar).

- **Stone:** `stone`, `flagstone`, `cobble`, `brick`, `limestone`, `sandstone`, `red-sandstone`, `granite`, `slate`, `basalt`,
  `marble`, `black-marble`, `obsidian`, `mossy-stone`. Bare rock: `rock`, `red-rock`, `pale-rock`, `yellow-rock`, `black-rock`.
- **Laid:** `wood`, `planks`, `dark-wood`, `pale-wood`, `parquet`, `tiles`, `checkered`, `mosaic`, `metal`, `carpet`, `straw`,
  `plaster`, `adobe`, `bone`, `crystal`.
- **Ground:** `dirt`, `earth`, `red-earth`, `clay`, `road`, `grass`, `dry-grass`, `meadow`, `moss`, `leaves`, `mud`, `marsh`, `sand`,
  `black-sand`, `gravel`, `ash`, `snow`, `ice`, `water`, `lava`.
- **Any colour:** put it after the name and the texture stays: `"rock#5a4a7a"` (violet rock), `"brick#8a8f98"` (grey brick),
  `"water#4a6a3a"` (green water). A bare `"#rrggbb"` is one flat colour: only for magic.

Let the place decide: a desert tomb is sandstone, a dwarf hall basalt, a palace marble. Give a cave's `background` and its rough
walls the same rock.

## Bridges

`{ "type": "bridge", "from": "H4", "to": "H9", "width": 2, "style": "stone" }`: `from` and `to` are the squares at its two ends (or
`[x, y]` for a slanting one); `width` counts east or south of them. The app rests both ends on the banks, adds the rails and says how far it runs. Draw the water or the
chasm first; never build a bridge out of rects and lines.

- `style`: `stone`, `grand` (wide, pale stone), `wood`, `log`, `planks`, `rope`, `iron`, `drawbridge`, `pontoon` (on boats), `rock`
  (a natural arch), `ice`, `roots`, `bone`, `light` (magic). `fill` for another material (`"red-sandstone"`).
- `broken: true` leaves a hole in the middle, `gap` its squares. `rails: false` for none. `elevation` in feet.

## Objects

- **Rooms:** table, round-table, chair, bench, bed, bunk-bed, chest, barrel, keg-rack, crate, sacks, baskets, pots, shelf,
  bookcase, cupboard, wardrobe, counter, desk, hearth, stove, cauldron, brazier, candelabra, rug, screen, mirror, bathtub, banner,
  potted-plant, harp, gong, throne.
- **More rooms:** chandelier (fallen), hammock, idol, treasure (a heap of coins).
- **Work:** workbench, forge, anvil, grindstone, kiln, loom, alchemy-table, gears, lever, weapon-rack, dummy, target.
- **Holy, dead and magic:** altar, shrine, lectern, pew, organ, bell, statue, pedestal, obelisk, standing-stone, pillar, broken-pillar,
  fallen-pillar, sarcophagus, coffin, grave, bones, cobwebs, magic-circle, portal, orb, pyre.
- **War and justice:** ballista, catapult, cannon, ram, siege-tower, siege-ladder, mantlet, barricade, sandbags, spikes, cage, gallows, stocks, rack.
- **Traps they have found:** pressure-plate, spike-pit, dart-trap (in a wall), blade-trap.
- **After a fight:** corpse, blood, scorch, fire (flames on the floor).
- **Yards and roads:** well, fountain, cart, wagon, carriage, chariot, sleigh, wheelbarrow, stall, tent, campfire, haystack, hay-bale, woodpile, trough,
  hitching-post, scarecrow, beehive, planter, signpost, lamp-post, post.
- **Plants:** tree, pine, birch, willow, palm, autumn-tree, blossom-tree, dead-tree, fallen-tree, log, stump, bush, ferns, bamboo, reeds,
  flowers, cactus, lily-pads, seaweed, mushrooms, giant-mushroom.
- **Rock and lairs:** boulder, stone, rocks, rock-spire, stalagmite, crystals (`color`), rubble, ore-vein, vent, nest, eggs, cocoon,
  skull, ribcage, rails, minecart.
- **Animals that only stand about** (one that matters in a fight is a token): hens, sheep, cow, horse, gulls, crows, bats, rats, fish,
  butterflies, fireflies.
- **Water:** rock-pool, coral-head, giant-clam, starfish, rowboat, raft, wreck, anchor, fishing-net, mast, ship-wheel, hatch, crane, rope-coil.
- **Ways:** stairs-down, stairs-up, ladder, trapdoor, grate.

Fires, forges, candles, orbs and portals glow by themselves; in the dark, add a `light` for what people can see by.
`broken: true` on a hearth, brazier, campfire, stove or candelabra: the fire is out, cold ash.

## Doors, windows and trapdoors

Give each its `style`; it decides how it looks and what gets past it while shut. Open or broken, everything does.

| Door `style` | Wide | Shut |
|---|---|---|
| `wood` (default), `iron`, `stone` | 1 | blocks all |
| `double`, `grand` (temples, keeps), `gate` (heavy timber) | 2 | blocks all |
| `barred` (a cell), `portcullis` | 1, 2 | see and shoot through it (three-quarters cover), nobody passes |
| `curtain` | 1 | walk through it, not see |

| Window `style` | Opens? | Shut |
|---|---|---|
| `shutters` (`color`) | yes | blocks all |
| `glass` (default), `leaded` | yes | light and sight pass; arrows and spells don't, until it is open or broken |
| `stained` | never | coloured light only |
| `bars` | never | light, sight and shots pass (three-quarters cover); people don't |
| `slit` (an arrow slit) | never | the same, for one archer |

- `span` makes one wider: counted east from `cell` on an `n` or `s` side, south on `e` or `w`.
- Climbing through an open or broken window costs 5 ft more movement; Large creatures don't fit, except squeezing. The app counts it
  and only sends someone that way when no door is near. Shooting in through an open window gives the target half cover.
  Whoever stands right at a window, slit or bars shoots out with no cover for the target.
- **Trapdoors:** `object` `trapdoor` with `style` `wood`, `iron`, `stone` or `grate` (seen and shot through), `open`, `locked`, and
  `to` for where it leads. `set_door` with only its `cell` works it.
- The player opens and shuts all of these themselves by clicking, next to their token; `locked: true` stops them until it is picked or
  forced. Give a portcullis `locked: true` unless they can reach its winch.
- `set_door broken: true` smashes one (glass shatters, a door is kicked in, bars are torn out); you settle the check or the damage first.
- Rooms with windows are lit by day through them, and darker in the corners; lamplight falls out at night. Give buildings windows
  on their outer walls. `generate_map` places doors and windows to suit each building.

## Say what the ground is

The player must be able to tell what they stand on without asking. A `note` is private: they never see it. So on **every
area that isn't ordinary floor**, set:

- `terrain`: `shallow-water`, `water`, `deep-water`, `mud`, `marsh`, `reeds`, `brambles`, `undergrowth`, `rubble`,
  `gravel`, `ice`, `thin-ice`, `rapids`, `deep-snow`, `soft-sand`, `salt`, `quicksand`, `stakes`, `caltrops`, `ditch`,
  `pit`, `lava`, `embers`, `ash`, `tar`, `acid`, `slime`, `tall-grass`, `crops`, `vines`, `roots`, `fungus`, `bones`, `coral`, `webs`, `scree`,
  `steep-slope`, `burning`, `chasm`, `clouds`, `wreckage`, or `rough`. Each has its own drawing,
  and its name shows when they point at it. It needs no `fill`.
- `depth` in feet for water, mud, ditches and pits. Water of 5 ft or more is drawn dark, shallower water pale with
  pebbles. Draw a river of changing depth as several areas: `{"type": "polygon", "points": [...], "kind": "water",
  "terrain": "water", "depth": 2}` at the ford, `"depth": 8` in the channel.
- `says` (optional): a few words they read there ("the ford, fast and cold").

Rules numbers and DCs stay in `note`. For something they haven't found (a trap, a covered pit) set no `terrain`, `depth` or
`says`, and write "hidden" in the note; add them when it is found.

A small worked example (a 10 × 8 room with a door and a pool):

```json
{
  "id": "cellar", "name": "Cellar", "cols": 10, "rows": 8, "background": "rock",
  "map": [
    { "type": "rect", "from": "B2", "to": "I7", "kind": "floor", "fill": "flagstone" },
    { "type": "line", "points": ["B2", "J2", "J8", "B8", "B2"] },
    { "type": "door", "cell": "E7", "side": "s" },
    { "type": "circle", "center": "G4", "radius": 1, "kind": "water" },
    { "type": "rect", "from": "C3", "to": "D4", "kind": "difficult", "note": "Collapsed shelves" }
  ]
}
```

Big tokens: Large is 2 × 2 squares, Huge 3 × 3, Gargantuan 4 × 4. A token's `cell` is its top-left square.

## Maps with several floors

One battlemap can hold a whole building: cellar, hall, gallery, roof. All floors share one fight and one initiative.
The player gets a button per floor, their map follows whoever acts, and through any gap they see the floor below with its
tokens moving. Use floors when a fight can cross them (a gallery over a hall, a ship's deck and hold, a tower, a
ravine with a bridge). For a place where the party just goes on to the next part, linked levels (below) are simpler.

- Make the scene as usual: its own map is the ground floor (0). Then add each floor with `update_map`: `floor: 1`,
  `floor_name: "Gallery"`, and its shapes in `map`; `-1` is the cellar. All floors use the same squares: C4 on the
  gallery is straight above C4 in the hall. `floor_height` in feet above the ground floor (default 10 a level).
  `floor_light` when it is darker or lighter than the rest. Call `update_map` with the same `floor` to change it later.
- **Gaps.** On an upper floor everything you don't draw is open air. Draw the boards there are to stand on, and cut
  holes with `"kind": "void"` areas on top (`{"type": "rect", "from": "E4", "to": "L9", "kind": "void"}`). Put a line of
  style `railing` round a gap: it stops walking, not sight. A cellar is solid ground where you draw nothing.
- **Outer walls** (and their windows) are drawn on each floor. Without one, the player sees and shoots out over the edge.
- **Stairs, ladders, trapdoors:** an object with `"to": {"floor": 1}` (add `"cell": "K3"` if it comes out elsewhere).
  Put one on each floor, leading back. The player takes them themselves, also in a fight; charge the movement.
- **Squares:** plain `C4` means the floor of whoever acts (through a gap: the floor below it). `C4@1` always means
  floor 1. Use it for doors, stairs, effects and loot on another floor. `add_token` takes `floor`.
- **Moving creatures:** `move_token` stays on one floor. `change_floor` (tool and step) takes them to another by
  `stairs`, `climb`, `fly` or `fall`. For a fall it finds where they land and tells you the feet; you roll the damage.
  A creature pushed over an edge by a spell the app plays falls by itself. A flyer that rises or sinks through a gap
  changes floor.
- **Sight, cover and range** count the floors and the height: a shot passes a gap only if the line really goes through
  it, both ways. `check_sight` says so. Areas and auras reach only the floor they are on; for a blast that spreads
  through a gap, play it on each floor.
- **Fog** is kept per floor (`reveal_area` and `hide_area` take `floor`). A floor the player shouldn't know of (a secret
  cellar) gets `floor_hidden: true`: no button until their token gets there or you `show_floor` it.
- `show_floor` turns their map to a floor, to point something out. `look` battlemap takes `floor`.

## How a map is drawn: raised walls, roofs, light and weather

The app does this by itself on every map: walls, doors, furniture and trees stand up, seen from straight above; houses
under the open sky have roofs; torches, lamps, fires and spells give real light with shadows; the campaign's hour and
weather (`calendar`, `pass_time`) show outdoors. It is only a look: sight, cover, fog and squares are exactly as on the plain map.
Your own `look` pictures stay plain and bright.

- **Roofs** lift by themselves while one of the party is inside, or a creature the player can see. They can take them off or put them
  back themselves (the Roofs button, or a right-click on a house). A creature under a closed roof does not show on their map:
  take that roof off (`map_look roof_off: ["C4"]`, any square inside) when they should see in, say through a window.
  A tower top or an open attic where people fight on the roof is a floor of its own (above).
- Weather can be clear, cloudy, fog, light rain, heavy rain, storm, snow, blizzard, wind, sandstorm or heat.
- `map_look` also sets the `roof_kind` (`flat` in the desert), a map's own `time` and `weather` (an endless night; `auto` follows the campaign again), and
  `sky: "open"` or `"covered"` when the app took a walled ravine for a cave, or a great hall for a yard.
- **`flat: true` is the way out.** If the raised walls get in the way in some place (the player can't make out a passage, a wall
  hides what matters), don't rebuild the map: switch it to flat, say nothing about it in the story, and play on.

## Generating maps

For a dungeon, cave, building, crypt, ruin or any outdoor fight, prefer **`generate_map`** to drawing by hand:
it is quick, looks good, and its walls and doors are right for fog and line of sight. Draw by hand only for a
place with a layout the story fixes (the player's own home, a famous hall), or change a generated one afterwards.

- **A fight breaks out where a scene card is showing:** `from_card: "<card id>"` makes that place: the same kind of
  building or street, the hearth, bar, stairs or well on the same side as in the picture, its hour, and snow if it
  lies. The front of the picture is the map's south edge, where the party stands. The same card gives the same map.
  Pass anything else (size, levels, dressing) to change it.
- Otherwise pick `style`. Under a roof: `building` (inn, house, temple, keep, shop, manor, smithy, warehouse, barracks,
  stable, tower (three floors), prison, library, mill, bathhouse, theatre, guildhall: the front door opens into the main room, private
  rooms lie behind it), dungeon, crypt, cave, mine (rails and carts), sewer, underdark. Built up: street, market, docks, courtyard (a
  castle's), gate (a town's gatehouse and walls), arena, village, ruins; every house can be entered. Open: forest, jungle, road, fields
  (a farm), hills, canyon, river, camp, swamp, bridge, graveyard, shore, snowfield, desert, mountain (a road along a drop, ledges above
  it), volcano, battlefield, seabed, sky-islands (over a drop), ship (at sea; on a large map two lie alongside for boarding), airship.
- **The same place in another mood:** `season` (spring, summer, autumn, winter), `condition` (burning, ruined, abandoned, after-battle),
  `region` (desert, northern, eastern: walls, roofs and trees), and as `theme` another plane: feywild, shadowfell, hell. They go
  together: a village, northern, winter, burning. Small animals stand about by themselves.
- **`floors`** puts the whole place on one map, so a fight can spread over it: a building's upper floors (`floors: 2` to 4,
  with a railed gallery looking down into the main room of an inn, keep, manor, temple or warehouse), or `floors: 2` for
  a ship's hold under her open cargo hatch. A ship's quarterdeck (8 ft), poop (14 ft) and forecastle (6 ft) are raised
  ground on the deck itself, reached by the steps. Prefer it whenever people may shoot, jump or flee between floors.
- Also `size` (small 20 × 15, medium 30 × 22, large
  44 × 32) or exact `cols`/`rows`, roughly how many `rooms`, a `theme` (ice, lava, overgrown, sandstone, or a plane),
  `stone` (what a dungeon, cave or stone building is made of: limestone, red-sandstone, granite, slate, basalt, marble, brick…),
  `entrance` (the map edge the party comes in by), `locked`, `secret_doors`, `lights`, `dressing` and `time`
  (day, dusk, night: the light outdoors) and `snow`. `levels: 2` to 4 makes separate linked maps (ids `<id>-1`, `<id>-2`…) joined
  by stairs; `level_styles` picks each one (`["building", "dungeon"]` = an inn with a cellar;
  below a street or market lie the sewers).
- You get back a **room key** (saved in `gm-secrets/maps/<id>.md`): each room's number, purpose, squares, ways
  out (doors, locked doors, secret doors, archways) and what's in it, the way in, good party squares, stairs,
  and a plan picture with room numbers. The player never sees the key or the numbers. Stock the rooms yourself: write
  what lives where into `gm-secrets/` before play, and place monsters with `add_token` (hidden until seen).
- Fog is on already (dark underground, light by `time` outdoors). Put the party on the party squares with
  `add_token`/`move_token` (the player's own tokens and companions), then show it.
- The same `seed` with the same options makes the same map; another seed, another map. Want a change? Use
  `update_map` (add objects, lights or shapes), `set_door`, or generate again with `overwrite: true`.
- **Secret doors** stay wall for the player until found. When they search a wall, call for Perception or
  Investigation and, on a success, `set_door reveal: true` (it plays as a step and logs "A hidden door is
  found"). A hidden vault behind one is marked in the key.
- **Levels:** the player takes linked stairs themselves when out of combat: the party (their tokens and companions within
  30 ft) moves to the other level and the table follows, and you hear it. In a fight, or to move anyone else,
  use `change_level` (default: the party, arriving next to the stairs that lead back). Creatures stay on their
  own level until you move them.

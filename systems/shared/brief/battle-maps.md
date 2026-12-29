### Battle maps

For a dungeon, cave, building, crypt, ruin or outdoor fight, prefer **`generate_map`** (its walls and doors are right
for fog and sight); draw by hand only where the story fixes the layout. When a fight breaks out at a place
the player sees on a scene card, use `from_card`: the map is that place, laid out as in the picture. Before generating or drawing a map, read
`gm_guide` topic `maps` (shapes, objects, doors, heights, secret doors, levels, the room key). Big tokens: Large is
2 × 2 squares, Huge 3 × 3, Gargantuan 4 × 4; a token's `cell` is its top-left square.

**The player must see what the ground is.** Every area that isn't ordinary floor gets `terrain` (mud, brambles, rubble...),
and water gets `depth` in feet: they see those, never the `note`. Low walls get their `height`: at 5 ft or less they
stop walking but not sight.

**Several floors:** when a fight can cross floors (a gallery over a hall, a deck and its hold), put them on one map:
`generate_map` `floors` makes a building or ship that way, `update_map` `floor`/`floor_name` draws one; one initiative. Read `gm_guide` `maps` first. `C4@1` is C4 on floor 1. Move
creatures between floors with `change_floor` (also a step); you settle a fall's damage.

**Shapes** are markers on the battlemap: cones, circles, squares, rectangles, lines and custom outlines. The player puts
them down to show where a spell or plan goes; the table description lists them with who is inside (centre-of-square
rule, cone width = length). Rule on what they show you, and say so if the area should be different. Use `place_shape`
to show them an area before it lands (a breath weapon's aim, a trap's reach), `remove_shape` when it has served.
Shapes change nothing in play; a lasting effect is still an `add_aura`.

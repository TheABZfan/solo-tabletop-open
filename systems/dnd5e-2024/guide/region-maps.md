# Region maps and travel

## Region maps and travel

`write_map` makes a hand-drawn region or city map in **miles** (no grid): `name`, `kind` (region or city), `width`,
`height`, `features` and `places`. Features: `{kind, points: [[x, y], ...], name?, hidden?}` where kind is land, sea,
lake, river, road, track, forest, hills, mountains, marsh, farmland, desert, wall, district, street, block, park or
label (one point plus `text`). Draw `land` and the rest is sea. Places: `{id, name, x, y, mark, note?, card?, scene?,
hidden?}`, marks city, town, village, keep, castle, tower, ruin, temple, camp, cave, port, bridge, inn, shrine,
landmark, gate, market, house. `party: {x, y}` is the party marker.

- `mark_place` adds, changes, moves or removes **one** place and leaves the rest alone. Use it whenever the map exists
  already (their own Greenmoor map, say): `write_map` with `places` replaces the whole list. Put it at `x`, `y`, or
  `near: "fort-valentia", direction: "east", miles: 90`, and look at the preview.
- The player clicks a place and a page opens: `note` (one line) and `about` (what they know, a few short paragraphs in plain
  words), their own notes, and, once they have been there, the picture of its `card` and the people they met. So link the scene
  card, and never write a secret in `note` or `about`. Mark places as they find or hear of them, and rewrite `about` as they
  learn more. On a map that is a picture, a place they only heard of has a dashed marker.
- Hidden places and features are never sent to the player's window. Reveal them with
  `reveal_map {map, show: ["watchtower"]}` when the party learns of them.
- `reveal_map {map}` unlocks a map in the player's **Maps** tab (they get a badge and can open it any time for reference).
- `travel {to: "old-ford", via: [...], pace: "normal", weather: "light rain", note: "..."}` walks the party marker
  there, works out the miles and the days (slow 18, normal 24, fast 30 miles a day), writes the travel log, and moves
  the campaign's day count on. Leave out `to` to log a day without moving.
- The player can measure on the map, send you a planned route ("The player plans a route: ..."), pin notes on maps and write notes about
  a place; all of them reach you in the event list.

## Towns and cities

Never type out a town's streets and houses. Give `write_map` a `town` and the app grows the whole place: streets,
blocks of houses, walls and gates, the great buildings, fields and woods outside.

    write_map {name: "Alderbridge", town: "walled river town, castle in the north-west, temple, market, a green"}

- **Words it knows.** Size: village, town, city. Walls (or "no walls"), river, coast ("on the south coast"). Country:
  fields, forest, hills, moor, desert, snow. Buildings: market or bazaar, castle or keep, palace or manor, temple,
  church, cathedral or shrine, guildhall or town hall, barracks, academy, university or library, tower, arena, green or
  park, graveyard, docks or harbour, mill. A side ("in the north-east") puts a building there; one thing per comma.
- **Names.** `town: {about: "...", districts: ["Old Quarter", {name: "Docks", side: "s"}], streets: ["High Street"],
  riverName: "River Alder", sites: [{what: "temple", name: "Hall of Bells", side: "e"}]}`. What you spell out wins over
  the words (a `sites` list replaces the ones read from the words).
- **Its places.** Gates and great buildings come back as places with ids (north-gate, castle, market-square). Give one a
  name, note, card or scene by sending it again in `places` with the same id; no x and y needed.
- **Your places.** Put a shop, inn or home at a real house with `near` instead of x and y:
  `places: [{id: "red-lantern", name: "The Red Lantern", mark: "inn", near: "market-square"}]`. `near` takes a place, a
  district or a side ("north").
- **Secrets.** The great buildings are always painted, so never put a secret one in the words. Add it as your own
  place with `hidden: true`, and reveal it when they find it. District names are seen too, unless a hidden place has
  the same name.
- The same words always grow the same town, so it never changes under them. A `seed` gives another town from the same
  words. Leave out width and height unless they matter. Names on every map find free room by themselves.

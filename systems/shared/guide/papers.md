# Letters and papers: handwriting and drawings

`write_handout` makes the paper, `look {what: "paper", id}` shows you what the player sees.

## Whose hand it is

- `writer`: who really wrote it. The first paper gives them a handwriting, kept in `gm-secrets/hands.json`; every later one
  is in the same hand. The player is never told, but they can recognise it, lay two papers side by side and ask. If they are right, they
  are right: don't make them roll for what they saw with their own eyes. A roll can still tell them more (the ink, the haste).
- Choose the style with `pen: {style}` the first time, to fit the person. Also `ink`, `size` (0.75 to 1.4), `slant` (-14 to
  14) and `shake` (0 to 1). Leave `pen` out and the app gives them a style nobody else has yet.
- `mood`: calm, careful, hurried, unsteady (drunk, on a moving cart) or trembling (old, ill, afraid). Same hand, other day.
- **A forgery**: `writer` is the forger and `imitates` the one copied. The strokes shiver and it leans and measures a
  little differently. Don't point it out: let them notice, or give a clue when they look closely. Somebody else writing down
  another's words is no forgery: the scribe is the writer.
- A name that must stay secret goes in `writer` only, never in `name`, `look` or the text.

Styles:
- `clerk`: practised and round; clerks, shopkeepers
- `schooled`: neat joined letters as taught at school
- `quick`: light and fast; travellers, reporters
- `scrawl`: a rough scrawl; smugglers, drunks
- `loose`: loose and airy; artists, the young
- `child`: a child, or somebody new to letters
- `careful`: round separate letters; a teacher, an honest farmer
- `plain`: upright and clear; builders, engineers
- `slanted`: slanted and educated; scholars, doctors
- `elegant`: fine copperplate; the nobility
- `courtly`: formal and even; courts, invitations
- `antique`: old-fashioned flourishes; the very old, old deeds
- `spidery`: thin and spidery; recluses, the frail
- `fine`: small and delicate; private letters
- `soldier`: blunt and firm; soldiers, sailors
- `capitals`: rough capitals; threats, brutes
- `narrow`: tall and squeezed; misers, bookkeepers
- `bold`: heavy and sure of itself; captains, merchants
- `brisk`: brisk and businesslike; officers, lawyers
- `monk`: a scribe's book hand; monks, wizards
- `runic`: old carved-looking letters; dwarves, druids
- `cramped`: tall, cramped and nervous; plotters

Print (posters, books) has no writer. Set `hand: "handwriting"` for a contract or page written by hand.

## The words

`~~struck out~~`, `__underlined__`, `^squeezed in above^`, `##blotted out##`. Use them as the writer would: a slip in a hurried
letter, none in a herald's. Struck words can still be read, so they tell them something; under a blot they may make out a
little, so put nothing there they must not know. Spelling belongs to the writer too, as long as it is easy to read.

`stock`: rag, parchment, cheap or fine. `wear`: one or several of creased, folded, stained (a cup's ring), damp, torn, burnt, bloody.
`notes`: what others wrote on it later, each with its own `writer`, `where` top, side or bottom.

## Drawing on it

`drawings` is a list; each is a sheet 100 wide and `high` high, x to the right, y down.

- `where`: top, bottom (default), left or right (the words flow round it), or over (anywhere on the paper: `at` [x, y] of its
  top left corner in hundredths of the paper). `width`: hundredths of the paper.
- `skill`: crude (a child, a drunk), plain, careful (a scholar, an engineer). Set `pen` (thickness, usually 0.4 to 1.2)
  and `ink` (brown, black, blue, red, green, purple, faded, pencil, charcoal, blood) if they aren't the writer's.
- `strokes`, each one of: `line` [[x,y],...] straight; `curve` smooth through the points; `closed` smooth and closed;
  `round` [x, y, r] or [x, y, across, up, turn]; `box` [x, y, w, h]; `arrow` (points, head at the end); `dots`;
  `shade` (corners of a shape filled with slanting lines, `gap` apart); or `say` with `at` and `size` (words, about 6).
  `pen` on a stroke changes its thickness. The app adds the wobble: give clean shapes.

How to draw well: decide the few shapes that make the thing known, and give them most of the room. An animal is a body
(`closed`, long), a head (`round`) that touches it, four legs that start on the body's edge, a tail, and the one feature
everybody knows it by (long ears, horns, a hump). Seen from the side. A map is a coast or road, three or four marks with a word
each, an arrow for north, a cross. A diagram is a big outline, its parts inside, and thin lines out to labels. Ten to
forty strokes are enough. Keep words clear of lines. A new drawing isn't shown to the player until you have looked at the picture
that comes back: fix it with the same `id`, then `handout {action: "show"}`.

```json
{"name": "A child's notice", "kind": "note", "writer": "Pip", "pen": {"style": "child", "ink": "pencil"},
 "text": "plese find Biscit. they have ^only^ one ear", "sign": "from Pip",
 "drawings": [{"high": 62, "skill": "crude", "pen": 1.1, "strokes": [
  {"closed": [[24,30],[34,25],[50,26],[64,25],[70,31],[69,40],[58,44],[40,44],[27,42]]}, {"round": [78,21,10,8.5]},
  {"line": [[31,43],[29,57],[33,57]]}, {"line": [[39,44],[39,58],[43,58]]}, {"line": [[57,44],[57,58],[61,58]]}, {"line": [[65,42],[67,57],[71,57]]},
  {"closed": [[72,14],[70,3],[77,12]]}, {"dots": [[76,19],[82,19]]}, {"round": [88,23,1.6]}, {"curve": [[79,26],[83,29],[87,26]]},
  {"curve": [[24,31],[14,26],[12,14],[18,10]]}, {"say": "BISCIT", "at": [13,52], "size": 8}]}]}
```

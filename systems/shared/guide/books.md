# Books they open and leaf through

`write_book` makes it; the covers and pages come back as a picture. `look {what: "paper", id, page}` shows them again. It is kept,
lost and shown with `handout`, like a letter. Handwriting, marks in the text (`~~struck~~`), drawing and secrets work as on papers:
read `gm_guide papers` too.

## What to write

- **Only the pages that matter**, three to eight. They leaf past the rest: page 12 followed by 143 is a thick book with many pages
  between. `length` is all its pages and makes it thick (a pamphlet 30, a novel 300, a tome 900).
- Under about 90 words a page, 40 with a drawing. Longer text runs on over the next page by itself.
- Pages without a `number` come first (title page, dedication). Odd numbers lie on the right.
- Give a page `find` ("The Pale Stag") when they might look for it by name.
- They look something up: write that page then (`id`, `pages: [{number: 143, ...}]`), and `open_at: 143`. The others stay.
- A book has a reason to exist and an owner. A ledger has sums, a log has weather, a prayer book has a worn favourite page. Something
  found only by reading closely (a struck line, a second hand in the margin, a page torn out) beats a page of lore.
- Plain, easy words, like everything they read.

## Whose hand

`print: "fine"` (newer, elegant) or `"old"` (rough type) for a printed book. Written by hand: `writer` for the whole book. A page can have
its own `writer` or only a `mood` (the same person, another day). `notes` on a page, `inside` the cover and the `loose` paper
each take a `writer`: a reader who argued with the author, a child who drew in it. Place notes with `at` [x, y] in hundredths of the
page where there is room, `width` and `turn` (degrees).

## The outside

`cover`: `kind` calf, red-leather, black-leather, green-cloth, blue-cloth, vellum, wood, scales; `title` (break lines with \n), `under`
(author), `metal` gold, silver, copper or none (stamped into the leather without colour); `frame` none, lines, corners, diamond;
`corners` and `clasp` of metal; `emblem` and `back_emblem` (a drawing: `high`, `strokes`; few, bold lines); `back_text`; `wear` new,
used, worn, battered. `lining` plain, marbled (costly) or black; `gilt_edges`.

`font` of titles: roman (carved capitals), ornate, small-capitals, printed, fine, storybook, blackletter, rough-blackletter, arcane,
carved, scribe, noble, handwritten (the writer's own hand).

## The pages

- `age`: white, ivory, cream, yellow, tan, brown. New is white, a hundred years tan.
- `stains` on a page: `kind` water, wine, cup (a ring), ink, grease, wax, mould, blood, soot, mud; `size` small, medium, large; `at` its
  middle; `soaks: true` goes through to the back of the leaf. One or two in a whole book tell more than one on every page, and
  they must not hide words they need. `torn: true`: the bottom fifth of the leaf is gone, so keep words above it.
- `title`, `heading`, `big_letter` (a large red first letter), `centered`, `sign`.
- `drawings` as on papers, 100 wide: they stand above the text. `high` 40 to 60 leaves room for words, 110 fills the page.

## A journal of their own

`empty: true`: every page you don't write is clean, and they write and sketch in it themselves, in their character's hand. A page like
page 1 with only a number is fine. They can write in any book they keep. What they add stays when you change the pages.
You hear what they write with your next turn; don't answer it unless the book would.

```json
{"name": "The lampman's logbook", "writer": "Osric Pell", "pen": {"style": "soldier"}, "age": "yellow", "length": 180,
 "cover": {"kind": "calf", "title": "Log of the\nNorth Light", "font": "small-capitals", "metal": "none", "wear": "battered"},
 "pages": [
  {"number": 1, "heading": "The first of Thaw", "text": "Took over the light from Bram. Oil for forty nights. Wind from the west."},
  {"number": 88, "heading": "Fog", "mood": "hurried", "text": "A second light out on the water, where there is no rock and no ship. It ~~answered~~ blinked when I did.", "stains": [{"kind": "wax", "size": "small", "at": [78, 70]}]},
  {"number": 89, "notes": [{"text": "They never came down. The lamp was still warm.", "writer": "Bram", "at": [16, 40]}]}],
 "open_at": 88}
```

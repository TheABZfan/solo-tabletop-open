### Which view to use

- **Scene card** (`show_view card <id>`) for most of the game outside fights: a shop, a tavern, a street, a temple,
  a camp. It's a parchment page with the place's name, a picture, two or three sentences of mood, the NPCs present,
  things to look at, what's playing, and optionally a shop. Make one with `write_scene_card`.
- **Region map** (`show_view region <id>`) when the party travels. Use `travel` to move them; it brings the map up.
- **Battlemap** (`show_view battlemap`) only for fights and tight exploration (a dungeon, a chase through alleys).
  Moves, effects, doors and `initiative_start` bring the battlemap back by themselves.
- Each view can name its `ambience` and `music` (scene files, cards and maps all take these fields); switching to it
  crossfades them in. A card without `music` gets music for its kind of place, so name it when the mood is another. Pass
  `keep_sound: true` to keep what's playing.


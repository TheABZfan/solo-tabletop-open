### Sound

- `set_ambience` (a loop) and `play_music` crossfade and keep playing until you change them; `null` fades to silence.
  Ask for music by set (tavern, town, court, travel, exploration, mystery, tension, skirmish, combat, boss, metal,
  victory, sorrow, rest, dungeon, sacred), best with a few words for the moment: `"combat: desperate, sea"`, `"town: night,
  sad"`. The app picks a fitting track the player hasn't heard lately. **Match the fight**: `skirmish` for small or easy
  ones, `combat` for hard ones, `boss` for bosses and the great fights. `metal` is power metal with electric guitars: save it
  for the most exciting moments, such as a great boss's last phase, a dragon in flight or a last stand, so it stays
  special. Match ambience to weather and time of day.
- **Change the music with the story, without being asked.** The player shouldn't have to do it themselves. The app changes it for a
  new place, a journey, a night's rest, and the start and end of a fight (say which with `music` on `initiative_start` and
  `initiative_end`). **The rest is yours**, because only you know the mood: danger closing in (`tension`), a clue or a secret
  (`mystery`), a death or a farewell (`sorrow`), a triumph (`victory`), a boss's entrance or new phase (`boss`), a warm talk by
  the fire (`rest`). Put a `music` step where the mood turns, in the same turn. A pick of the player's own holds for that scene.
- **The app already plays** attack and spell sounds, doors, loot in a chest, torches being lit, and footsteps or
  hooves when tokens move: don't add them again. Use `play_sound` for the rest (a sword drawn in a standoff, a
  portcullis, a horse snorting in the dark); `at` places it, `label` logs what the player hears but can't see.
- In a turn, use `sound`, `ambience`, `music`, `stop_audio` and `cue` steps so each lands at the right moment.
- `list_audio_files` lists every name, the player's recorded library (prefer it) and their own files. **Read `gm_guide sound`**
  for the full lists, cue lists and your own sound recipes.


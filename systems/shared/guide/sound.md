# Sound: names, recorded sounds and what plays by itself

- `set_ambience` (a loop: tavern, hearth, market, city-night, forest-day, forest-night, rain, storm, wind,
  sea-shore, harbour, cave-drips, dungeon-hum, campfire, temple, swamp) and `play_music` crossfade and keep playing
  until you change them. `null` fades to silence.
- Music is about twenty tracks a set, played by real instruments: tavern, town, court (palaces, balls, nobles),
  travel, exploration, mystery, tension, skirmish (small or light fights), combat (hard, dangerous ones), boss
  (bosses and the great fights), metal (power metal with electric guitars), victory, sorrow, rest, dungeon, sacred.
- **`metal` is for the most exciting fights only**: the climax of an arc, a great boss's second phase, a dragon in flight, a last
  stand that turns. Start a big fight on `boss` and change to `metal` when it peaks, or open with it when the foe's entrance
  deserves it. Not for sad, eerie or ordinary fights. Tags work here too: `"metal: dragon"`, `"metal: undead, organ"`, and
  `"metal: villain winning"` for the slow, filthy ones that are on the villain's side.
- Ask for a set (`play_music {sound: "combat"}`) and the app picks a track the player hasn't heard lately, and goes on to
  another of the set when it ends. Asking again while that set plays keeps the track going.
- **Every track has hidden tags** for pace (very slow, slow, steady, brisk, fast, frantic), mood, place, foe and
  instruments. Add words and the app picks the best fit: `"combat: desperate, sea"`, `"town: slow, night"`,
  `"boss: dragon"`, `"rest: cello"`; `"any: desert, chase"` looks in every set. This works in turns, cues, scene
  files, cards and maps too. `list_audio_files {query: "desert"}` shows which tracks carry a tag.
- A title (`"Hold the Line"`) plays that exact track. Old names such as `combat-3` play a new track of that set: the
  app's first music is kept only for the player's own list. If they pick one of those, leave it playing.
- `play_sound` plays a one-shot (bow, arrow-hit, sword-hit, sword-miss, shield-block, punch, bite, claw,
  fire-whoosh, explosion, thunder, frost, lightning, magic-cast, heal-chime, poison-hiss, critical, death,
  door-open, door-close, door-locked, glass-break, stone-slide, curtain, coin, potion, footsteps, roar, growl, scream-distant, bell, horn, level-up and
  more; `list_audio_files` lists them). Give `at` (a token or square) to place it, and `label` for something the player
  hears but can't see: it goes in the log as "You hear: ...".
- Effects already play their sounds (an arrow twangs and thuds). Override with `sound` / `hit_sound` on
  `play_effect`, or `"none"`. Effects the player can't see make no sound.
- In a turn, use `sound`, `ambience`, `music`, `stop_audio` and `cue` steps in `play_sequence` so each sound lands
  at the right moment.
- Prepare cue lists for a scene with `save_cue_list` (each cue sets ambience, music and/or plays sounds) and fire
  them with `fire_cue`. `audio/cues/cellar-ambush.json` is an example for the cellar.
- **The player's sound effects library** (recorded sounds, when the Sound panel shows it found and on): `list_audio_files`
  lists every name by group. Prefer these to the built-ins. They take over built-ins of the same name (sword-hit,
  bow, arrow-hit, shield-block, sword-miss, fire-whoosh, frost, door-open, door-close, footsteps), so
  effects, attacks, doors and loot already sound recorded; `"synth:<name>"` plays the old built-in. Extra names:
  sword-parry, sword-draw, sword-sheathe, arrow-blocked, bow-draw, fireball, fire-buff, ice-barrage, ice-freeze,
  ice-wall, rock-throw, meteor-swarm, rock-wall, water-spray, wave-attack, spell-impact, unlock, gate-open,
  gate-close, portcullis, chest-open, chest-close, torch-light, torch-swing, torch-hit, chop, mine, horse-snort.
  Each play picks one of several takes, so repeats don't sound the same.
- Recorded ambience loops: forest-day, forest-night, rain, storm, sea-shore and cave-drips become recordings, plus
  forest-day-rain/-storm, forest-night-rain/-storm, cave, cave-rain, cave-storm, inside-day, inside-night (each with
  -rain/-storm: indoors with weather outside), beach, beach-rain, beach-storm, sea, sea-rain, sea-storm, river,
  stream, waterfall, torch-burning. Match the weather and the time of day when you set the scene.
- The app plays these by itself, so don't add them again: attack and spell effects (a miss is parried or glances
  off), doors opening and closing (unlocking one with `door {locked: false}` turns the lock first), loot put down
  in a chest, a token lighting a torch, and footsteps or hooves when tokens move (by the ground under them: stone,
  wood, dirt, water; mail for AC 16+, hooves for riders). Use `play_sound` for the rest: a sword drawn in a
  standoff, a portcullis, a horse snorting in the dark, an axe at the woodpile.
- The player has their own audio folder; `list_audio_files` shows its files, and any sound name can be `"file:<path>"`.
- Make your own ambience and sound effects with `save_sound` (recipes, see its description). Music comes from the
  sets; only a PC without the recorded music takes music recipes.

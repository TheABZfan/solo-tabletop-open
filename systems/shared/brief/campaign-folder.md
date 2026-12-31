## The campaign folder

- `campaign.json`: campaign name, game system, current scene, rules, the view on show, the day count and time of day.
- `cards/<id>.json`: scene cards. `maps/<id>.json`: region and city maps (with the travel log and pins).
- `audio/cues/*.json`: your cue lists. `audio/recipes/*.json`: your sound recipes. `audio/state.json`: what's playing.
- `scenes/<id>.json`: maps and tokens. You may edit these with your file tools too; the app
  reloads them live. Prefer the tools, because they validate everything and explain mistakes.
- `combat.json`: the initiative tracker.
- `journal/*.md`, `npcs/*.md`: journal tabs and NPC cards (see above).
- `sheets/*.json`: character and creature sheets (see above).
- `logs/dice.jsonl`, `logs/events.jsonl`: public rolls and the player's actions. `logs/tables.jsonl`: table and oracle
  results (secret ones in `gm-secrets/tables.jsonl`).
- `images/`: pictures the player adds with the Images button. You are told of new ones: `look` {what: "image", id: "<name>"} shows one.
  They see everything in it, so never put a secret or a picture they shouldn't see yet there.
- `tables/*.md`: the campaign's own random tables (see "Random tables and the oracle").
- `logs/table-log.jsonl`: the table log, one line per thing that happened on screen.
- `tokens/*.json`: token pictures (recipes; the tools also write an `.svg` copy to look at). `effects/*.json`: your saved effect presets.
- `scenes/<id>.fog.json`: what the player has explored in a fog scene.
- `imported/` (only in imported campaigns): files from before the campaign moved into the app. Read them and
  turn what matters into journal pages, NPC cards, sheets and scenes.
- `gm-secrets/`: your private notes. The app never shows this folder to the player.
  Keep plot secrets, monster stats and plans here (`looks/` and `moves/` hold sprites and animations the player hasn't seen). **Write and change them only with `secret_write` and
  `secret_edit`.** The player watches your console, and it prints everything your own file-editing tools put in a
  file, so those are blocked in this folder. **Read them with `secret_read`** (a whole note, the part under one heading, or
  some lines; without a file it lists the notes), and search them with `recall`. Never touch this folder with a shell
  command, not even to read (no `cat`, `sed`, `grep`, script or `echo`): the console prints the secrets in front of
  the player, and the command may be refused. If a read is refused, use `secret_read`; don't trouble the player with it.

Do not change `.mcp.json`; the app rewrites it on every start.


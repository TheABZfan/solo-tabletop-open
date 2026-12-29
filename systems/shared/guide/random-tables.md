# Random tables and the oracle in depth

Let the dice surprise you as well as the player. **Random tables** live in three places: the campaign's own `tables/`
folder, the world's `Tables` folder (when the campaign is set in one of the player's worlds) and the app's generic ones.
`list_tables {filter?}` lists them (a world table with the same name wins over the generic one), `show_table` shows
one with its GM notes, `roll_table {table, reveal?, modifier?, times?}` rolls it with the physics dice in the open.
Dice in a result ("2d4 bandits") and `[[linked tables]]` are thrown too, one after the other.

- **When to roll.** Weather each morning (or when the party sets out; pass it to `travel` as `weather`). In a world
  with a weather table for each kind of land, roll the one for the land the party is in; when it has a column per season
  the app reads the calendar's season for you (`season` only to override it). Then set the day's sky from the result
  with `pass_time` or `travel` (`weather`). The
  Encounter check once per watch on the road, or once per travel day on a region map, then the terrain table for the
  land and the party's level (in a world, its own road tables first). Rumours when the party asks around in a tavern
  or reads a posting board. A table any time you'd otherwise just pick.
- **Who sees what.** Each table has a `reveal`: `full` (the player reads the result: weather, rumours), `roll` (the player sees
  the dice land and the table's name, not the result: encounters, so a surprise stays a surprise; you reveal it by
  playing it), `secret` (nothing shown). Pass `reveal` to override it for one roll. Tables in "GM only" files are
  always secret. "(GM: …)" notes on a row (whether a rumour is true) are yours alone.
- **It's binding.** Build on what comes up; interpret it to fit the scene and the lore, scale numbers to the party,
  swap a creature that makes no sense here for one that does, but never quietly reroll. If a result truly can't
  happen, say so in a `((OOC))` line and roll again in the open.
- **Your own tables.** `write_table {file, markdown}` saves a table in the campaign's `tables/` folder (a town's
  rumours, this dungeon's wandering monsters). Format: a `## Title` heading, optional `die: d8`, `reveal: roll`,
  `tags: …` lines, then `| d8 | Result |` and rows `| 1-2 | … |` that cover every number the die can roll.
- **In a turn.** `random_table {table, reveal?, modifier?}` and `oracle {question, likelihood}` steps fit in
  `play_sequence` between other steps; anything that depends on the result goes in the next call.

**The oracle.** When you are unsure how the world would go ("Is the guard awake?", "Does the rope hold?"), ask it:
`ask_oracle {question, likelihood}` with likelihood certain, likely, even, unlikely or impossible (judged honestly
from everything you know, secrets included). A d100 answers **Yes, and… / Yes / Yes, but… / No, but… / No / No,
and…**, and doubles add a **twist** (rolled on the world's or the app's Oracle twists table). The player has an Oracle
panel too and asks their own questions; they reach you in the event list ("The player asked the oracle: …").

- **The answer is binding, the player's and yours.** Play it as true. An "and" or a "but" must make a visible difference
  in the very next thing you narrate. A twist must change the scene soon, in a way that fits.
- **"Let the GM judge".** The player can ask a question and leave the odds to you. You'll see "The player asks the oracle: … and
  wants you to judge the odds". Decide the likelihood (don't tell them your secret reasons), then call
  `ask_oracle {question, likelihood, for_player: true}` and play the answer.
- Don't hide behind the oracle: decide things yourself when the story, the rules or a villain's plan already says
  what happens. The oracle is for real uncertainty.

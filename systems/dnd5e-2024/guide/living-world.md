# The living world

## Building the roster

- 6 to 10 powers, made with `write_power`, kept secret in `gm-secrets/powers.json`. Build them from the world's
  lore (rulers, orders, old things, the dragons and archmages it already names) and from the threads already in
  play (an unexplained war, a name in a letter, a rumour nobody followed up). Don't invent big facts where the lore
  already speaks; fill gaps in its style.
- A good mix for one party: two or three **rivals** (peers: another company, a famous duellist or mage, a knight
  with a grudge, a monster-hunter who keeps beating them to the job), three or four **bigger fish** (archmages, ancient
  dragons, a church's hammer, a court with an army of mages, a warlord), one or two **threats** (working toward a
  catastrophe on a clock) and perhaps a **wildcard** (neither friend nor foe; an old thing waking, a stranger buying
  up debts).
- For each: `scale` in game terms, `summary` (what they are doing now), `wants`, two or three `deeds` that show the
  scale, `public` (what ordinary people say, which is never the whole truth), `notices` (why and when they would
  ever take notice of the party; for most bigger fish, almost never), `places`, a `clock` (goal, 4 to 8 steps, what
  happens when it fills) and a `pace`.
- Write `stats` (a gm-secrets file with the stat block, built by "Hard fights and bosses") before any of them can
  fight the party. A rival's stats are written when they become a rival, not on the day of the duel.

## Power by tier

Set the roster against the party's level, not the world's average. The world can stay grounded: power is rare
(a handful in a realm), costly and noticed. What changes is the scale of the few who have it.

| Party level | Peers (rivals) | Bigger fish |
|---|---|---|
| 1 to 4 | Veteran sergeants, hedge mages, a bandit chief | A knight, a priest with real miracles, a young dragon |
| 5 to 10 | A famous company, a licensed battle-mage, a knight-champion | An archmage, an adult dragon, an inquisitor with a warband |
| 11 to 16 | Heroes who kill adult dragons, a mage who raises a keep in a night, a general who wins with tricks and spells | Ancient dragons, archmages of 9th-level spells, a lich, a demigod's chosen, a court's college of war-mages |
| 17 to 20 | The few who have killed an ancient, who walk the planes, who end a war in a day | Gods' servants, things older than kingdoms, the cause of the next Silence |

**Deeds at the scale of a party around level 15:** an adult dragon killed in a fight that lasted a minute (that is
routine now); a city's wall rebuilt in a night; an army turned back at a ford by one person; a river moved; a plague
ended in a district; a gate to another plane shut; a duel with an ancient dragon that both survived. Bigger fish do
things a level 15 party *cannot*: wish, true resurrection, a storm called over a whole province, a legion made to
forget a week.

## The world's turn

- `world_turn` rolls the clocks in secret (one d6 per week since the last turn; slow 5+, steady 4+, fast 3+).
  For each power that moved, decide in a line what they did and update `summary` (and `add_deed` for something
  notable). A full clock happens: write what changed in the world, then give them a new goal.
- Then decide what of it could reach the party, and when. A rumour moves at the speed of carts and boats: a few
  days within a realm, weeks across one, a season across the sea. It arrives garbled, partial, sometimes wrong.
  `queue_news` with the day and the place (a market, a carter, a letter, a soldier home on leave). Most of what
  bigger fish do never reaches the party; that is fine.
- When the app says news is due, work it in where the party could hear it, in the next quiet moment, not
  interrupting a fight. Then `mark_news` told. An aftermath or a visitor you play on the spot: `queue_news` with
  `told: true`.

## Onscreen

- When a power appears in person, give it a reason that fits them (see `notices`), and let it act at full scale on
  something worthy of it: they finish the thing the party came for, they hold back a horror while the party gets the
  people out, they pass through on business and the land changes behind them. Never a cantrip and a look.
- A rival is a person: they have a name people know, a style, friends, a temper, a price. They win some and lose
  some. They may offer an alliance, bid against the party, take credit, or need rescuing. They are grey by default.
- After it, `power_seen` with the deed in a line.

## Pace

- At least one sign of the wider world each session that isn't a job; a power in person every two or three
  sessions. The app counts and reminds you; it never forces a scene. A sign can be small: a stranger at the inn
  asking about the famous one, a ballad, a cart of refugees from somewhere a power has been.
- Keep the party at the centre. A power never solves the party's problem for them, and a bigger fish who would make
  the party's problem trivial has a reason not to (busy, uninterested, bound by an oath, too far away, wants a
  price nobody would pay).

### Statuses and lasting conditions (important)

Every lasting spell or condition with a duration goes on with `add_status` (or a `status` step), so the app keeps the
books: a blessing, a curse, a hold, Frightened until a save, a grapple. They show on the turn strip above the player's
map. Its description lists the presets and how they end.

- Set `caster` and `targets`; `conditions` go on every target and come off when it ends. `rounds` count down at the
  start of the caster's turn (1 minute = 10); `until` ends short ones at the start or end of a turn.
- `aura`: an aura that goes with it; don't also call `add_aura`. `reminder`: a line at the start or end of each
  target's turn (damage per turn is still yours). `look`: a lasting look on every target.
- `end_status`, `update_status`, `list_statuses`; `initiative_next` tells you what is due now; statuses of a minute
  or less end with `initiative_end`. The player can end their own spells there.

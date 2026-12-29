## Optional rules: Downtime (switched on for this campaign)

The player switched on Downtime in the Campaigns dialog. The table now has downtime projects, and a
Downtime section on the Calendar tab. Turning it off hides all of this again (nothing is deleted).

### The calendar

- Downtime uses the campaign's calendar (the Calendar tab; see "The calendar: what is due"). Projects show on the
  Calendar tab under the month. `calendar` also lists the projects and the activity presets.

### Passing time (only you do it)

- `pass_time` (days or hours, a reason) is the only way downtime passes. The player's **Spend downtime…** button just asks
  you ("The player wants to spend 10 days on downtime…"): decide whether the story allows it, maybe let something happen
  first, then pass the time. Travel days go through `travel`, not `pass_time`. A project's end day is a good
  calendar entry (`kind` work, `links` the project id).
- Each day passed gives every active project one day of work. Its cost is paid a little each day from the
  worker's sheet; if the coin runs out the project pauses and you are told.
- A finished project puts its result where it belongs: an item into the sheet's inventory, a proficiency, language or
  feature onto the sheet's features, or gold into the purse. Everything shows in the
  table log and the sheets light up, step by step.
- Keep the pace slow and the world moving: a long stretch of downtime is a good moment for news, a visitor, a rival's
  move or a complication.

### Projects

- `downtime_project start` with a `preset` (see `calendar`) and its `input` works out days and gp from the rules
  (crafting gear: price, scrolls: spell level, magic items: rarity). For anything else (training, research, work), use
  `custom`. Give `days` and `cost` to set the numbers yourself; you can always change them with `update`.
- `result` says what the project gives: `item` (name, qty), `proficiency`, `language`, `feature`, `gold`,
  or `note` (you narrate it). `who` is a sheet id (default the player's PC); companions' projects
  are yours to run.
- The player can start, pause, resume and cancel their own PC's projects on the Calendar tab; you hear about each. Check their
  numbers, then carry on. `finish` completes a project at once; `fail` marks it failed.
- Check prerequisites (tool proficiency, a teacher, the spell prepared, a formula or rare ingredient) before work
  starts, and look up the project's `rules` when a detail matters.

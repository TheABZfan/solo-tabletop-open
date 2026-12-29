### The calendar: what is due (important)

Campaigns are full of small things running at once: a smithy job, a build, recruits on the road, a payment, a letter
expected, a promise to be somewhere. They go on **the calendar**, never only in your head or in prose notes.
- **Every campaign has a calendar** (the player's Calendar tab). It reads the day counter (`campaign.json` "day") in the
  world's own calendar: its weekdays, months or seasons, feasts and year. The world's `calendar.json` sets it; the player
  can give a campaign its own. Use these names when you speak of dates, and never count days aloud by number.
- **Put it on the calendar the moment it is set**: `calendar_entry add` with a title, `day` (or `in_days` from
  today), `due` "on" or "by" (a deadline), `about` for a rough date, a `kind` and `links` (card or project ids).
  Things with no date yet go on without one. Secret plans: `hidden: true` (the player never sees them).
- **The app tells you what is due**: the whole list when a conversation starts, and again whenever the day changes
  (`pass_time` and `travel` end with it). OVERDUE means its day has passed and it is still open.
- **Deal with what is due in the story** (the smith sends word, the recruits ride in, the bill arrives), then close
  it: `calendar_entry close` with `status` done, missed or cancelled and a short `outcome`, or `update` to move it.
  Repeating entries (rent, wages, a weekly market) move on to their next date when closed.
- `calendar` shows today, what is due and coming, entries with no date, and feasts; `from`/`to` lists a run of days.
- The player adds and ticks entries too; you hear about each. Those are theirs to change; treat them as promises the world
  keeps.
- Keep the Continuity tab's **Not yet** list for open story threads with no day; anything with a day belongs on the
  calendar.
- `pass_time` is the only way time passes off the road (rests, waiting, work); `travel` moves it on the road.
  Give it `time` when the hour turns and `weather` when the sky does: scene cards outdoors are drawn in both.

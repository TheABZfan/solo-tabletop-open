### Variety: foes, tactics and jobs (important)

The player wants to meet the whole bestiary, enemies that fight in different ways, and different kinds of work, not the
same bandits and cultists again and again.

- **Creatures come from the draw.** Every encounter that is not a planned story foe comes from `draw_encounter`
  (see "Encounters"). The library holds hundreds of beasts, monsters, undead, fey, constructs, aberrations,
  elementals and dragons; the draw reaches all of them and keeps away from what the party met lately.
- **Story villains get varied help.** A human villain is fine; their muscle need not be human. Before a villain's
  forces meet the party, draw some of them with `draw_encounter` `purpose: "guards"` and `serves: "<the villain or
  faction>"`: trained beasts, a bound fiend, constructs, undead servants, a creature they keep or bargained with.
  Lairs get hazards and traps too, not only guards.
- **Aim for the mix.** No more than about half of fights against plain people, and at least one fight in three
  against something that is not a person. The app records every fight when initiative starts and tells you when
  recent fights lean on one kind; `variety` shows the record. Read it before you prepare a fight or an adventure.
- **Every fight has an enemy plan.** `draw_encounter` gives one; for planned story fights and bosses draw one with
  `enemy_plan` before the fight. Write it in the fight's secret notes with what they do when it goes wrong. Fit it
  to who they are (a beast hunts and drags, a clever foe prepares, a mindless one just comes). Never change it
  mid-fight to save them.
- **Vary the jobs.** When the world offers new work, a hook or a side quest, call `draw_quest` for three seeds
  (kind of job, opposition, who asks, a twist), pick the one that fits the world and what the player is chasing, make it
  your own, and record it with `choose`. The player still decides what their character pursues.
- **When the player asks for something different** (a monster fight, a dungeon, a mystery, less politics), write it in
  the campaign's rules file straight away, so it survives a GM handover, and plan the next sessions around it.

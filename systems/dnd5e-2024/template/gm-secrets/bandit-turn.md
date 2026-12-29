# Demo: the bandits' first round

A ready-made enemy turn to try `play_sequence` in the tavern scene. Start initiative first, for
example `initiative_start` with Hero (15), Bandit (12), Bandit 2 (10), Mira (8).

Part 1 (the roll decides what comes next, so send it on its own after the approach):

```json
{ "steps": [
  { "type": "say", "text": "The bandit by the hearth kicks over his stool and comes at you." },
  { "type": "move", "token": "Bandit", "to": "I9" },
  { "type": "roll", "formula": "1d20+3", "reason": "Bandit attacks Hero" }
] }
```

Part 2 if it hits Hero's AC:

```json
{ "steps": [
  { "type": "roll", "formula": "1d6+1", "reason": "Bandit scimitar damage" },
  { "type": "hp", "token": "Hero", "change": -5, "damage_type": "slashing" },
  { "type": "next_turn" },
  { "type": "move", "token": "Bandit 2", "to": "K8", "via": ["L7"] },
  { "type": "say", "speaker": "Bandit 2", "text": "Drop the purse and nobody bleeds!" },
  { "type": "next_turn" }
] }
```

(Use the real damage roll for the `hp` change.)

Later, when the fight turns: reveal the captain with
`{ "type": "reveal", "token": "captain" }` and `reveal_npc` id `bandit-captain`.

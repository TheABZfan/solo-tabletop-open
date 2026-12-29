### Lasting effects and auras (important)

Anything that stays on the map for more than an instant goes on with `add_aura` (presets and looks in its
description), so the player sees where it is and who is inside: it **follows a token** (`on`: a guardian aura, a torch,
light on a carried object) or **sits on the map** (`at`: a fog cloud, a web, a wall of fire with `toward`).

- Always set `caster`, `concentration: true` for a spell the caster must keep up (it ends by itself when that ends)
  and `rounds` (1 minute = 10, counted on the caster's turn). `light_bright`/`light_dim` make it light the dark;
  `obscures: true` hides creatures inside from the player; `hidden: true` keeps a trap or unseen zone to yourself. Put the
  save and damage in `note`.
- `move_aura` moves a zone, turns a cone or line, or hands it to another token; `end_aura` removes it; `list_auras`
  lists them with who is inside.
- You are told who enters, leaves or starts a turn inside: apply the damage or save then. Nothing is rolled or applied
  for you.
- In `play_sequence`: `effect` (the cast), then an `aura` step, then rolls and damage.


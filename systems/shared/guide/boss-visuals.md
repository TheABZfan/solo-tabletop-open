# Sprites and moves of your own for a boss

For a creature that matters: a boss, a set-piece monster, a villain who comes back. Everything here stays in
`gm-secrets/` and is unseen until it is used on the table. **Don't tell the player you are making it**, in words, in an id or
in a file name: the console may show an id, so use neutral ones (`b1`, `b1-hurt`, `b1-m1`), and write who they belong
to in the boss's note with `secret_write`.

## When, and how much

Do this **between scenes, as soon as a major enemy is likely within the next session or so**, never while the player waits
for a turn. First ask what is already there:

1. **Its look.** `prepared_look` for someone from the world's lore; then `creature_sprites`: if a template with the right
   colours and options shows this creature well, use that (`make_creature_sprite` with `secret: true`). Only if it doesn't,
   add `parts` to the nearest template, or draw all of it (`template: "drawn"`).
2. **Its moves.** Most of its attacks are fine with the presets. Make a move only for what nobody else does: **one
   signature attack**, and for a climactic boss also an entrance, a change of form if it has one, and a death. Two to
   four in all. A move seen every round gets dull: keep signature attacks for the moments that count.
3. **Check them.** Look at the preview and the stills, and fix what is unclear, too small, too big or off its target. Two or three rounds
   of fixing is normal. Then note in the boss's file which id is for what, and when to play it.

Every design is your own: never copy a creature from a game, film or book.

## Drawing a shape

A picture is a list of shapes in a box **200 by 200, seen from above, facing up** (y grows downward), centred on 100,100.
Later shapes lie on top. Each shape has ONE of:

- `oval`: `[x, y, r]` or `[x, y, rx, ry]`
- `blob`: `[[x, y], ...]`, a smooth closed outline
- `limb`: `{through: [[x, y], ...], from, to}`, a tapering arm, horn, tail or tentacle, `from` wide at its root, `to` at its tip
- `path`: an SVG path (letters M L H V C S Q T A Z and numbers), for anything with corners

and may have: `fill` (a "#rrggbb", a colour name, a colour slot of the sprite such as `main`, or `none`), `edge` (outline
colour or `none`), `width` (of the outline), `opacity`, `finish` (`round` lit from the upper left, `flat`, `metal`, `glow` a soft light), `scales`,
`both` (and its mirror image on the other side), `under` (sprites: beneath the template's body), and `move`, one or a
list of up to three: `{kind, amount, times, delay, at, way}`. Kinds: `sway` (degrees round `at`), `spin`, `breathe` and
`flicker` (percent), `bob` (units, toward `way`), `flap` (percent, wings), `orbit`, `wave` (limbs only). `times` is how often
in the two-second loop; `delay` 0 to 1 sets shapes out of step.

What works at the size of a token:

- **One clear idea and a clear outline.** It is seen about two centimetres wide. Big shapes first, then a few details.
- **A light and a dark side, and one bright accent** (eyes, a wound, a rune) in a colour nothing else on it has.
- Put roots of limbs under the body (`under: true`, or earlier in the list), or their flat ends show.
- Show the front: eyes, jaws or horns near the top, so that the player sees which way it faces.
- 15 to 35 shapes is plenty. Let two or three things move, slowly, out of step with each other.

`make_creature_sprite {id: "b1", secret: true, template: "drawn", colors: {main, dark, light, glow}, options: {ending: "embers"}, parts: [...]}`.
`ending` is what is left when it dies: slump, puddle, wisp, embers or rubble. Over another template, `parts` keeps all its
options. A second form is a second sprite; keep its outline related to the first, so the player knows it.

## Making a move

`make_move {id, move: {label, pictures: {name: [shapes]}, parts: [...], blow, harm}, sprite, squares}`. `label` is what the log
says when it plays: a name the player may read. Each part starts at its own `start` (ms) and is either

- **one of the app's effects**: `preset` or `recipe` with any of their knobs (`gm_guide step-effect`), or
- **a picture you drew**: `picture` with a `motion`, `squares` (how wide its box is), and if you like `turn`, `spin`, `count`
  (copies), `ghost` (see-through light), `radius` (feet: it catches everyone inside), `duration`, `color` and `color2` (its light),
  `particles`, `shake`, `power`, `impact: false` (no ring as it lands).

| motion | what it does |
|---|---|
| `fly` | from the caster to the target, its top first |
| `reach` | stretches from the caster to the target and draws back: chains, tongues, tentacles, roots |
| `rush` | charges through the target and out the other side |
| `sweep` | swings past the target in an arc: claws, scythes, tails |
| `close` | two mirrored copies snap shut on the target, tops meeting: jaws, hands, traps |
| `drop` | falls from above: hammers, rocks, a foot |
| `rise` | comes up out of the ground: spikes, hands, a whole creature |
| `bloom` | opens where it is and fades: a flower, a rune, a mask |
| `ripple` | a ring running outward: draw it as thin rings |
| `stamp` | lies on the floor under everyone: pools, circles, shadows |
| `circle` | copies circle round: skulls, blades, ravens |

`at` is where a part plays: `target` (default), `caster`, or `each` (every creature the blow caught). `from: "target"` runs it the
other way (something torn out of the target). `when: "hit"` or `"miss"` plays it only then. `sound` and `hit_sound` name a sound
effect; give a move at least one, on the moment it strikes. `blow` is the number of the part that strikes (1 is the
first; default the last one that goes to the target): damage lands with it, and its area decides who is caught.
`harm: false` for a move that hurts nobody.

A good attack is **a sign, a strike, an aftermath**: something gathers (0.2 to 0.5 s), it hits hard, something lingers. Under 3 seconds
in all; an entrance or a death may take 4. Don't light everything: one bright moment.

A signature attack, whole:

```json
{
  "label": "Thorn Jaws",
  "pictures": {
    "root": [{ "limb": { "through": [[100, 198], [88, 140], [112, 80], [100, 4]], "from": 26, "to": 8 }, "fill": "#4a3526" }],
    "jaw": [
      { "path": "M12 150 C20 88 60 66 100 64 C140 66 180 88 188 150 C160 120 130 112 100 112 C70 112 40 120 12 150 Z", "fill": "#4a3526", "width": 3 },
      { "path": "M26 112 L34 58 L54 88 L68 34 L84 74 L100 12 L116 74 L132 34 L146 88 L166 58 L174 112 C140 84 60 84 26 112 Z", "fill": "#e2dcb8", "width": 3 }
    ]
  },
  "parts": [
    { "picture": "root", "motion": "reach", "squares": 1.4, "color": "#6d8a3a", "duration": 1300, "impact": false, "sound": "creak" },
    { "picture": "jaw", "start": 450, "motion": "close", "squares": 2.2, "color": "#a8d44a", "color2": "#f0ffc0", "particles": "leaves", "shake": 0.5, "sound": "bite" },
    { "recipe": "bind", "start": 1000, "when": "hit", "color": "#6d8a3a", "color2": "#a8d44a", "duration": 900 }
  ],
  "blow": 2
}
```

## Using them

- **Attack:** the move's id is a `preset`: in an `effect` step before your rolls' damage, or as the `effect` of the attack on
  the boss's sheet, and then the `attack` step plays it, hit or miss, by itself.
- **Entrance:** place the token hidden, then in one `play_sequence`: `{type: "effect", preset, from: <its token>}`, `{type: "reveal", token}`. It
  appears as the blow lands.
- **Change of form:** `{type: "effect", preset, from}`, `{type: "look", token, art: "b1-hurt"}`: the new sprite is there as the blow lands.
- **Death:** `{type: "effect", preset, from}`, then `{type: "hide", token}` if nothing is left of it. Without a hide it lies there fallen, as every sprite does.

In the stills, `then: "appears"`, `"vanishes"` or the id of the second sprite shows it that way.

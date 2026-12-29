# Narrator: look-alike words

Some words are spelled the same but sound different by meaning ("made of lead" is "led", "lead them home" is
"leed"). The narrator voice can't tell, so the app guesses from the nearby words, and you can tell it for sure:
give the `say` (tool or step) a `sounds` list, one entry per look-alike word in the line, `as` being one of the
spelled-out sounds below.

    say: text "She will lead you past the lead coffins.",
         sounds [{"word":"lead","as":"leed"},{"word":"lead","as":"led"}]

- The same word twice with different sounds: two entries, in the order they come in the line. One entry covers
  every time the word comes up.
- Words joined by a hyphen ("lead-lined") are read as written; no entry needed.
- Only the voice changes; the words on screen stay as you wrote them. Never respell the word in the text.
- The player can click a look-alike word in the narration to pick its sound themselves; their pick and their pronunciation
  list win over yours.
- A word not on this list that the player reports as wrong: tell them, the app's list can grow.

## The look-alike words

- lead: "led" (the metal) or "leed" (to guide, or in front)
- read: "red" (already read, in the past) or "reed" (to read, now)
- wind: "wind" (moving air) or "wined" (to turn or twist)
- winds: "winds" (moving air) or "wynds" (turns or twists)
- wound: "woond" (an injury) or "wowned" (turned or twisted)
- tear: "teer" (from crying) or "tair" (to rip)
- tears: "teers" (from crying) or "tairs" (rips)
- bow: "boh" (for arrows, or a ribbon) or "bough" (to bend low, or a ship’s front)
- bows: "bohs" (for arrows, or ribbons) or "boughs" (bends low)
- close: "cloce" (near) or "cloze" (to shut, or the end)
- live: "liv" (to be alive, to dwell) or "lyve" (alive, or burning)
- lives: "lyves" (more than one life) or "livs" (dwells, is alive)
- row/rows: "roe" (a line, or to use oars) or "rao" (a loud argument)
- dove: "duv" (the bird) or "dohv" (jumped head first)
- does: "duz" (as in “does it?”) or "doze" (female deer)
- minute: "minnit" (sixty seconds) or "my-newt" (tiny)
- desert: "dezzert" (sand and dunes) or "dizzurt" (to abandon)
- deserts: "dezzerts" (sandy places) or "dizzurts" (abandons, or what one deserves)
- refuse: "re-fewz" (to say no) or "ref-yoose" (rubbish)
- sow: "soe" (to plant seed) or "sau" (a female pig)
- bass: "base" (a low sound) or "bas" (the fish)
- excuse: "ex-kyoos" (a reason given) or "ex-kyooz" (to forgive or let off)
- content: "CON-tent" (what is inside) or "con-TENT" (satisfied)
- entrance: "EN-trance" (a way in) or "en-TRANCE" (to enchant)
- object: "OB-ject" (a thing) or "ob-JECT" (to disagree)
- present: "PREZ-ent" (a gift, or here now) or "pre-ZENT" (to show or offer)
- record: "REK-ord" (a written account) or "re-CORD" (to write down)
- rebel: "REB-el" (one who rises up) or "re-BELL" (to rise up)
- project: "PROJ-ect" (a plan) or "pro-JECT" (to throw or cast forward)
- suspect: "SUS-pect" (someone suspected) or "sus-PECT" (to think it likely)
- protest: "PRO-test" (an objection) or "pro-TEST" (to object)
- conduct: "CON-duct" (how one behaves) or "con-DUCT" (to lead or carry out)
- permit: "PER-mit" (a licence) or "per-MIT" (to allow)

# Token art

## Token art

Tokens without a picture are a coloured disc with initials. Give important ones a picture:

- `make_svg_token`: a shape (`circle`, `shield`, `hexagon`, `diamond`, `square`, `rounded`, `octagon`, `pennant`,
  `seal`), `color` and `accent` (`"#rrggbb"` or names like `moss`, `crimson`, `bone`), a `pattern` (`plain`, `stripes`,
  `quarters`, `chevron`, `dots`, `ring`, `halves`, `diagonal`, `cross`, `saltire`, `checks`, `border`), a `glyph` and/or
  `initials`, and a `side` for the border: `party` (gold), `ally` (green), `neutral` (grey), `enemy` (red), or a
  `border_color` of its own. `border_style`: `single`, `double` or `studded`. `rank`: a mark under the symbol (`bar`,
  `two-bars`, `chevron`, `two-chevrons`, `star`, `two-stars`). `badge`: a second small symbol at the top right.
  Symbols: sword, axe, hammer, bow, staff, dagger, shield, skull, flame, paw, fang, claw, wing, eye, crown, leaf,
  droplet, moon, star, sun, horns, gear, tentacle, swirl, club, butterfly, helm, heart, potion, key, lantern, web, mask,
  horn, crossbow, spears, shield-wall, horse, tower, swords, banner, anvil, trident, wolf, raven, boar, stag, tree,
  mountain, anchor, ship, snowflake, lightning, hand, book, scroll, coin, rose, hourglass, candle, bell, scales, wheel,
  quill.
- **Company colours** (`company_colours`): everyone on a company's squad lists wears the company look with their
  squad's symbol, by name, on every map. A new squad always goes on the same template with its own fitting symbol.
- **Monsters from the rules library:** `make_svg_token` with `monster: "Goblin Warrior"` (or `add_token`
  with `monster`) makes a picture from the creature type (undead get a skull, beasts a paw, fiends horns...)
  with its initials, and `add_token` also sets the right size. Reuse pictures: every Goblin can use
  `monster-goblin-warrior`.
- `make_pixel_token` for set-piece enemies: a palette of up to 16 colours keyed by one character each
  (`.` is see-through) and a grid of equal-length rows, 8 to 64 wide (32 × 32 works well). Up to 4
  `frames` make a slow idle loop. `outline: true` adds a dark edge. A bad row is refused with its number.
- Both return a preview image. Put a picture on a token with `token` in the call, or `update_token art`.
- **The player chooses the look of their character and their companions** (Token look on their sheets or on their token).
  It is kept on the sheet (`tokenLook`), and every token linked to that sheet wears it on every map: when you
  place or move the party on a new or generated map, link the token to the sheet (`sheet`) and it shows their
  choice by itself. A different `art` on such a token is ignored; only the player changes the look. You hear about
  each change ("The player changed Mira's (companion) token look").
- **Designs must be your own.** Never copy or imitate a character or creature from a game, film or book
  (including official art of monsters): draw your own take on the creature type.
- The player can change their own token's look (a simple design, or a picture already on the map). You hear about it.

## Automatic sprites (every token on the battlemap)

Every creature token on a battlemap wears a sprite without you doing anything. The rules, in order:

1. **The player's choice wins**: the look on a pc or companion sheet (`tokenLook`), and their own token's picture.
2. **Your sprite for that token or that name**: a creature or pixel sprite you put on the token, or one you made
   with `make_creature_sprite` and `for_names` (every "Imperial Pikeman 1, 2, 3..." wears it).
3. **The automatic sprite**, picked by:
   - the name: big monsters with a template (dragon, owlbear, giant...) and ordinary animals (wild, farm and pets).
     Colour words count ("Black Hen", "Spotted Cow"), numbered ones get mixed coats, "Pack Mule" is loaded. For a
     pet with a name of its own ("Biscuit"), open its description with what it is: "a scruffy brown dog";
   - undead people (skeleton, zombie, ghoul, ghost, vampire) as recoloured people;
   - people: humanoids, anything named by a role (guard, knight, bandit, priest, wizard, archer...) or kin
     (dwarf, elf, orc, goblin...), and any named NPC with no type. Words on the NPC card (kin, "woman", clothes)
     help pick;
   - otherwise the parts builder for the creature type (`kind`), coloured by words in the name (fire, frost, shadow).
4. **Company colours** go on top (black disc and gold rim for the Blacks, squad badge, livery colours).

What you control:

- `side` on `add_token` / `update_token` (party, ally, neutral, enemy): the rim colour. Default: the party for
  the player's and companions' tokens, otherwise enemy.
- `kind` (the creature type, e.g. "beast", "undead", "fiend", "humanoid"): `add_token` with a `monster` fills it in.
  `kind: "object"` (or marker, item, trap, hazard) for things placed as tokens: they keep a disc.
- **Numbered names** for crowds: "Bandit 1", "Bandit (2)", "Goblin #3". They share one picture with a few
  variations (hair, beard, skin) and the number shows on the base, so the player can tell them apart.
- The base always matches the token's `size` (Tiny a small plate, Large 2x2, Huge 3x3...), so set the size right.
- Old discs you made for named NPCs become sprites; their symbol moves to the base's badge.

## Facing

Every sprite faces a way (degrees clockwise from north, kept on the token). It turns by itself: to the way it last
moved, toward the target of its attacks and spells, and, until it has turned once, toward the nearest creature of
the other side. `update_token` `face`: a direction (north, ne, east, se, south, sw, west, nw), degrees, a token or a
square to face, or "auto" (back to facing the nearest foe). Use it to set a scene: guards facing the door, an ambush
watching the road, a crowd facing the speaker.

## Riders

`mount` on `add_token` / `update_token` puts the token on a horse: its own sprite (an automatic one, one you made, or
the look the player chose for their character or a companion) sits in the saddle, legs down the flanks. The token becomes
Large (a pony: Medium) and goes back to its own size with `mount: "none"`.

- `kind`: horse (default), pony, warhorse (dark by default).
- `coat`: bay, chestnut, black, grey, white, dun, palomino, buckskin, roan, brown.
- `markings`: blaze (white face stripe, white socks), socks, pinto (white patches), piebald (white on black),
  dapple (pale rings), appaloosa (white rump with spots).
- `barding`: caparison (cloth in the rider's cloak and trim colours: a company's livery shows) or plate.
- Changing one thing keeps the rest (`mount: {"barding": "plate"}`).
- Tokens named as riders (rider, horseman, cavalry, lancer, outrider, hussar, dragoon, mounted) ride a plain horse
  without `mount`; give them `mount` for a coat of your choice.

## Common folk

Ready-made commoners for towns, farms and roads. The automatic sprites use them for tokens named by trade (Farmer 2,
Dwarf Smith, Milkmaid, Innkeeper, Villager 4) and for named NPCs with no other role.

- Looks: farmer (man: straw hat and a pitchfork, hoe, rake, scythe, shovel or grain flail; woman: headscarf, basket,
  milk yoke, bucket or a hen), labourer (sack, barrel, crate, firewood), townsfolk (everyday clothes, maybe a basket,
  jug, loaf, stick, bucket or flowers), merchant (ledger, purse, letter), innkeeper (apron; tray, tankard, jug,
  ladle), smith (apron, hammer), servant (broom, bucket, tray, candle), fisher (rod, net, basket), scholar (robe,
  book), lamplighter (lantern, or a lantern on a pole), beggar (rags), noble (fine clothes), shepherd (smock,
  crook), woodcutter (axe, firewood), crier (chaperon, hand bell), butcher (apron, cleaver).
- Kin: human, elf, half-elf, dwarf (beards, mostly stout or built), halfling and gnome (curls), half-orc (tusks), tiefling
  (horns, red or violet skin), dragonborn (a dragon's head; the skin colour is the scales).
- Men or women: from the name and card (woman, maid, wife, lady...; Goody, Dame, Mistress; names like Martha or
  Hilde); a numbered crowd mixes both.
- Seasons: townsfolk dress for the season on the campaign calendar (season names with winter, summer, autumn,
  fall, harvest or spring in them count; card words like "wrapped in furs" too). Winter: long fur-trimmed coats,
  fur hats, knitted caps, fur-edged hoods, scarves, shawls, blankets, fur cloaks. Autumn: waistcoats, smocks,
  chaperons, flat caps, hooded cloaks. Spring: waistcoats, light dresses, bonnets, short capes. Summer:
  shirtsleeves, sundresses, wide straw sun hats, no cloaks. A job's own kit (apron, tools, robe) stays.
- Every named townsperson with no number gets their own clothes and colours from their name (always the same).
- Clothes colours: any "#rrggbb" or colour name, or a person preset: linen, russet, woad (blue), madder (red),
  weld (yellow), moss (green), sable (black), finery (purple and gold), oat, cream, grey, charcoal, brown, rust,
  ochre, forest, teal, sky, navy, plum, rose, saffron. `accent` is a second colour for cloak, hat and wrap.
- Make your own from one: `make_creature_sprite` `folk: {"look": "innkeeper", "race": "halfling", "sex": "woman",
  "clothes": "madder", "accent": "#2e4a30", "season": "winter"}` and change anything with `options` (armour
  clothes, dress, shirt, vest, smock, winter-coat, sundress; `apron`; helm hat, straw-hat, kerchief, fur-hat,
  wool-cap, flat-cap, sun-hat, bonnet, linen-cap, fur-hood, chaperon, hood; `wrap` scarf, shawl, mantle, blanket,
  fur-wrap; cloak hooded or short; weapon: any tool or everyday thing below) or `colors` (shirt, hat and wrap
  have their own slots). Add `for_names` to dress every token of a name that way.
- Everyday things in hand: pole-lantern, candle, walking-stick, crook, bucket, jug, tankard, loaf, hand-bell,
  fishing-rod, flowers, cleaver, ladle, purse, letter, hammer; in both arms or hands: hen, hoe, rake, shovel,
  thresher, woodaxe, barrel, crate, firewood, yoke (two buckets), tray, net (and the older pitchfork, scythe,
  basket, sack, lantern, broom, book). The small ones go in the left hand too (`offhand`).

## Beast-headed and other ancestries

Person option `ancestry` gives the 2e ancestries (and their 5e cousins) their own heads, tails, wings and
bodies, in their own skin, fur, feather or scale colours, over any armour, weapon and cloak: tengu (kenku), aarakocra
(wings), catfolk (amurrun, tabaxi), kitsune (`tails` 1 to 9), ratfolk (ysoki), kholo (gnoll), shoony, kobold,
lizardfolk (iruxi), nagaji, tripkee (grippli), vanara, minotaur, centaur (a horse's body: make the token
Large), anadi (eight legs), automaton, poppet, conrasu, goloma, fleshwarp, leshy, ghoran, sprite (Tiny,
dragonfly wings), strix, azarketi, goblin (long ears), skeleton, fetchling, dhampir, nephilim, dragonblood.

- The automatic sprites use it when the token's name ("Tengu Scout", "Kobold 3"), its NPC card or its linked sheet's
  ancestry/heritage names one; the role still picks the kit (a tengu archer has a bow, a catfolk merchant a ledger).
- Parts one by one: `head` (bird, cat, fox, rat, hyena, dog, lizard, kobold, frog, bull, snake, monkey, spider, skull,
  leaf, flower, doll, automaton, conrasu, goloma, fleshwarp), `tail` (none to take one off), `wings` (feathered, bat,
  insect), `lower` (horse, spider), `ears` (long, fin). `skin` is the fur, feathers or scales, `hair` the mane, crest,
  markings or leaves, `coat` a centaur's horse or an anadi's spider body, `glow` an automaton's eyes or a sprite's wings.
- Helms, hoods and hats sit on the head with the beak or muzzle poking out; horns come through.
- Make one: `make_creature_sprite` `folk: {"look": "innkeeper", "ancestry": "ratfolk"}`, or `template: "person"`,
  `options: {"ancestry": "tengu", "armour": "leather", "weapon": "longsword"}`.

## Vehicles

Template `vehicle`: a handcart, cart, wagon, covered-wagon, carriage, chariot, sleigh or siege-tower seen from above, front to the north. It turns
the way it moves like any token.

- `add_token` with a vehicle's name (Hay Cart, Covered Wagon, Merchant Wagon, Coach) sizes it (handcart Medium, cart
  Large, siege tower Gargantuan, the rest Huge), sets kind "vehicle" and gives it its sprite on a neutral base.
- Options: `team` none, one (shafts), two or four (a pole; make it Gargantuan), `animal` horse, mule or ox, `coat`
  (any horse coat), `cargo` barrels, sacks, crates, hay or mixed (open beds), `driver`, `lanterns`.
- Presets: oak, weathered, red, blue, green, noble (black lacquer and gilt). Colour slots: wood, frame, metal,
  canvas, paint, trim, roof.

Template `boat`: a raft, punt, skiff, rowboat, barge, sailboat, longship, galleon or airship, bow to the north, with ripples round it.

- `add_token` with a boat's name (Raft, Punt, Skiff, Fishing Boat, River Barge, Sailing Boat, Longship, Galleon, Airship, Ferry) sizes it
  (raft, punt, skiff Large; rowboat, barge Huge; the rest Gargantuan) and sets kind "boat". An airship goes anywhere.
- Options: `boatman` (a punter with their pole, a rower, a helmsman), `oars`, `sail` set, furled or none, `stripes`,
  `cargo` barrels, sacks, crates or mixed, `prow` plain or dragon, `wake`.
- Presets: oak, weathered, tarred, red, blue, raider. Colour slots: wood, frame, metal, canvas (sail), paint, trim
  (a longship's shields), roof (rope).

**Riding.** Vehicles and boats carry tokens. A token whose squares all lie on the vehicle's squares is aboard (shown in
`get_table_state`); moving the vehicle moves everyone aboard with it, each keeping its place and walking on screen
together. `board_vehicle` {vehicle, tokens} puts them on (room: Large 4 Medium, Huge 9, Gargantuan 16; bring them
next to it first); `leave_vehicle` {vehicle, tokens?, to?} gets them off beside it, dry land first off a boat. A boat
keeps to map areas of kind `water` when the map has any (`through_walls` hauls it over land). A vehicle doesn't
block anyone walking (they climb on), and the player can drag a vehicle that one of their tokens rides on.

## Creature sprites (bosses and major monsters)

Big or important monsters can be a **creature sprite** instead of a disc: an original top-down drawing that stands on
a square base covering exactly its squares (rim in the side colour), breathes and shifts slowly, and turns to face
the way it moves. Make your own for bosses and set-piece monsters, so they don't look like the rank and file.

- **Automatic.** `add_token` / `make_svg_token` with a `monster:` from the rules library that matches a template
  (dragons, wyverns, hydras, giants, trolls, owlbears, mummies, liches and more) gets a sprite by itself, with the
  right size.
- `creature_sprites` lists the templates, or with `template` shows one's presets, colour slots and options.
- `make_creature_sprite`: `template` (or `monster` to pick it from a name), `preset` (a colouring), `colors` (change
  single slots: `"#rrggbb"` or colour names), `options` (horns, wings, heads, weapon...), `side` / `border_color`
  for the base rim, and `token` to put it on. Calling it again with the same `id` changes only what you pass. It
  returns a preview: check it.
- Templates: dragon (17 colourings incl. gem, shadow and bone dragons; horns, frill, ridge, tail, whiskers),
  wyvern, eye-tyrant, frost-burrower, yeti, owlbear, giant-spider, hydra (2 to 9 heads), great-worm,
  gelatinous-cube (what is stuck inside), troll, giant (weapon, beard, helm, armour, flame; `heads: two` for an ettin, `eye` for a cyclops), tentacle-horror,
  tentacled-psion, mummy, lich, death-knight, balor, tarrasque, and `animal` (option `kind`: wolf, dog, sheepdog,
  terrier, fox, bear, boar, cat (lions, tigers), house-cat, horse, donkey (mules too), camel, cow, sheep, goat, pig, deer,
  rabbit, squirrel, hedgehog, raccoon, skunk, beaver, badger, weasel, rat, bat, frog, snake, crocodile, beetle, seal, bird
  (flying), and on the ground duck, goose, swan, hen, rooster, turkey, peacock, pigeon, songbird, parrot, penguin, pelican, heron (crane, stork,
  flamingo), ostrich (emu, axe beak); giraffe, kangaroo, panda, lemur, sloth, anteater, armadillo, mole; butterfly, moth, firefly, locust, ray,
  starfish, clam; `markings`, `mane`,
  `horns` (incl. `curled`, `swept`, `unicorn`), `wings` (a pegasus), `saddle`, `pack`, `dire`, `glow`).
- Planar and undead templates (picked by name; an unknown celestial, fiend or elemental gets its family's):
  `angel` (presets deva, planetar, solar, dawn, seraph, warden, fallen; `form` warrior, seraph (six wings),
  wheel (turning rims of eyes), herald (folded wings, trumpet), hound (dog-headed warden); `wings` 1 to 3 pairs,
  `weapon` sword/mace/bow/none, `armour`, `halo`, `eyes`, `fallen`; erinyes too), `couatl` (feathered serpent),
  `winged-lion` (`head` lion or man: lammasu, shedu), giant preset `empyrean`, `demon` (`kind` marilith, glabrezu,
  vrock, hezrou, nalfeshnee, dretch, succubus, fly, ape, brute), `devil` (`kind` horned, barbed, bone, bearded,
  chain, ice, spined, legion, courtier, lemure, pit; `weapon` fork/glaive/spear/chains/scepter/mace/claws, `wings`,
  `torn`, `crown`), `mercenary-fiend` (yugoloth types; `kind` mantis, winged, jackal, grey), `imp` (`kind` imp, quasit, mephit; mephit presets fire, ice, mud, smoke, steam, magma, dust),
  `elemental` (`kind` fire, water, air, earth; presets incl. magma, blue-fire, ice, swamp, smoke, storm, stone, mud),
  `genie` (`kind` djinni, efreeti, dao, marid; `weapon` raises a scimitar, `turban`), `salamander`, `xorn`,
  `spirit` (`kind` ghost, wraith, specter, banshee, shadow; `chains`, `crown`, `wail`; see-through),
  `flameskull`, `wisp` (no shadow; `face`), `naga` (`kind` living or bone; presets guardian, spirit, bone, water).
- **Make several of a kind look different**: a different preset, one changed colour slot or one option (a
  scarred eye tyrant with fewer stalks, a hydra with one more head, a giant with an axe instead of a club).
- **Your own creatures**: template `custom` is a builder from parts: `body` (round, long, serpent, upright, insect,
  blob), `head`, `legs` (0 to 8), `arms`, `wings`, `tail`, `horns`, `eyes`, `tentacles`, `spikes`, `pattern` and
  `glow`, with presets (swamp, cave, fire, ice, shadow, bone, fey, sand, blood) and colour slots. Use it for
  anything no template fits: an invented beast, a mutated boss, a homebrew horror. Give it a `name`.
- For something the parts can't make, draw it with `make_pixel_token` and `base: true`: it stands on the same
  square base instead of a round frame (draw it top-down, filling the grid).
- Template names are neutral on purpose. Call the token whatever the creature is in the story.

## Person sprites (the party, companions, NPCs)

Template `person` draws a person seen from above, facing the way they move, on a **round base**: the player's character,
the companions, and NPCs who matter (a rival captain, a duelist), or an iron construct (`body: construct`).

- Options: `body` (person, construct, or empty: a suit of armour walking by itself, a light in its visor), `figure` (man, woman), `build` (skinny, average, built, stout, obese, or huge for a giant of a person;
  clothes and armour are fitted to whichever it is; set both to suit the description), `bare` (chest: stripped to the waist; sleeveless), `armour` (plate, scale, mail, brigandine,
  leather (hardened, stitched), studded, hide (furs), padded (quilted gambeson), coat, robe, clothes, dress, breastplate (mail shirt and shoulders, a steel plate over breast and back), half-plate (plate back and shoulders, mail sleeves and skirt), splint, chain-shirt (short mail over a tunic in the cloak colour), lamellar, o-yoroi (lacquered lamellar, broad shoulder boards, skirt panels; lacing in trim), lattice, leaf (elven), coral (sea folk), segmented (Roman hoops of steel over a tunic; armour is the tunic, metal the plates), muscle-cuirass (an officer's, with leather strips; metal and shirt slots), toga (armour is the toga, trim its stripe, shirt the tunic)), `scale` (plate faced with scales), `helm` (visor-down, visor-up, open, great (flat-topped),
  bascinet (pointed snout), sallet (long tail), barbute (T-face), kettle (wide brim), nasal, coif (mail hood; mail armour with cap, kettle, nasal or open wears one underneath), cap, morion (swept brim), burgonet (peak, plated neck), spectacle-helm, spired-helm (cloth-wrapped cone), legion-helm, officer-helm; hood, hat, straw-hat,
  tricorne, cavalier (wide, one side pinned up), hunter-cap (long peak), beret, turban, wizard-hat, bandana, crown, circlet, laurel, beast-pelt (a wolf's or bear's mask and hide),
  kerchief, the seasonal hats above, none; plate gets a gorget, other metal helms a mail aventail), `hair` (short, cropped, curls, shoulder, long, braid, topknot, bald), `beard` (none, short, full), `tusks`,
  `ears` (round, pointed), `weapon` (greatsword, longsword, shortsword, rapier, scimitar, dagger, handaxe, battleaxe,
  greataxe, warhammer, maul, morningstar, mace, flail, club, sickle, glaive, halberd, spear, trident, staff, wand,
  bow, longbow, crossbow, torch, none, plus everyday things; 2e's armoury too, for any system: one-handed bastard-sword, katana, falcata, nine-ring-sword, khopesh, sawtooth-saber, kukri, dogslicer, orc-necksplitter, war-razor, main-gauche, katar, tekko-kagi, sai, kama, temple-sword, gnome-hooked-hammer, dwarven-waraxe, nunchaku, whip, starknife, sling, pistol, hand-crossbow, javelin; two-handed elven-curve-blade, horsechopper, ranseur, partisan (a broad blade with flaring side wings), scythe, war-flail, bo-staff, spiked-chain, meteor-hammer, bladed-scarf, sling-staff, musket, repeating-crossbow), `lit` (the weapon glows), `cloak` (plain, fur, torn,
  none), `mark` (on the cloak's back: hand, sun, horn, star, kettle, or any company symbol). Presets: steel, blacks,
  leather, robes, iron and the clothes colours. Colour slots: armour, metal, trim, cloak, cloakTrim, fur, skin, hair,
  blade, grip, glow, shield (a painted shield's colour), plume, hat, hatBand, feather.
- **Hats and feathers in any colour.** `hat` colours whatever is on the head: felt, straw, linen, a hood, a crown, even a
  steel helmet (left alone, each keeps its natural colour). `hatBand` is its band, ribbon, lace, spots or jewels. `feather`
  (the option) goes in any hat, hood or helmet, or in bare hair: single, pair, ostrich (big, curling), fan (three), long
  (barred pheasant tails), peacock (with eyes); the `feather` colour slot is its colour. A description that says
  "a blue hat with a long white feather" or "a red-crested helm" does this by itself.
- **Legions in the old Roman manner.** Tokens or cards named for the rank dress themselves: hastati, legionary, principes,
  triarii, decanus, optio, centurion, praetorian, tribune, legatus, aquilifer, signifer, cornicen, rorarii, auxiliary, senator,
  consul, "Marrowen soldier". By hand: armour mail, scale, or one of ten that
  come without a cloak unless you set one. Hoops: segmented, segmented-broad (few wide hoops), segmented-scaled (scale
  shoulders), segmented-leather, segmented-parade (brass and steel, white strips). Moulded: muscle-cuirass, cuirass-field
  (plain, belted), cuirass-leather, cuirass-eagle (gilt wings on the shoulders), cuirass-lion (lion masks). The leather ones take
  the grip colour, eagles and lions the trim. Helm legion-helm or officer-helm;
  crest brush, or crosswise for a centurion; weapon gladius, spatha, pugio, pilum, vine-staff, eagle-standard, banner,
  war-horn; shield scutum; shieldFace winged; back marching-pack. Tunics and shields are red unless you colour them.
- **Kit.** `offhand`: a second weapon or a torch in the left hand (dagger, shortsword, scimitar, rapier, handaxe,
  mace, club, sickle, wand, torch, lantern, longsword, kama, sai, main-gauche, katar, tekko-kagi, nunchaku, kukri, war-razor, dogslicer, khopesh, sawtooth-saber, katana, starknife, pistol, hand-crossbow, whip). `shield`: heater, kite (long), round (wooden), targe (studded
  leather), buckler, tower, oval, scutum (big, curved, square), or floating; `shieldSize` small, normal, large; `shieldFace` auto (suits the shape),
  steel, wood, leather, painted (the shield colour), or two colours (shield + trim): halved, quartered, diagonal,
  chevron, band, cross, saltire, bordure, checky, winged (wings and bolts); `shieldMark` (the same marks as the cloak); `shieldOn` arm or back
  (with a two-handed weapon it is slung on the back; a spear or trident goes one-handed beside a shield).
  `oneHanded: true` holds a two-handed weapon (greatsword, greataxe, maul, glaive, halberd, staff, crossbow...; not a bow)
  in the right hand alone, so the left arm can take a shield on the arm or an `offhand` weapon.
  `back`: auto (a quiver with a bow or crossbow), none, quiver, pack (with a bedroll), bedroll, scabbard (a blade
  across the back), marching-pack (a soldier's pack on its pole). `crest` on a helm: plume (plume colour), ridge, horns, wings, brush (stiff horsehair, plume colour), crosswise (the same, side to side). `surcoat: true` puts a cloth tabard over the armour (shield colour, trim hem, mark on the back when there is no cloak). `pauldrons`: auto, layered, round,
  spiked, none. Give people kit that fits the story and their station: a knight's painted shield in their colours,
  a sell-sword's battered round shield, a hunter's quiver, a traveller's pack.
- The base: `base_shape` (disc for people by default, square for monsters), `base_color`, and `badge` (a symbol in
  a small disc at the base's lower right: the character's own symbol).
- **The party wears them through the sheet.** Pass `sheet` (the pc or a companion): the sprite (id
  `look-<sheet id>-sprite` unless you give one) becomes the sheet's `tokenLook` and wins over any other picture on
  every map. The old disc look stays, and the player can switch back on the sheet's Token look.
- **Keep them up to date.** When the kit changes in the story (plate taken off, a fur cloak for the
  winter), call `make_creature_sprite` again with the same `sheet` (or id) and only what changed;
  every token wearing it updates. Weapons and shields need none of this: the sprite holds what the sheet has and what
  they last attacked with (`update_token` `in_hand` changes it without an attack).
- **Glows are automatic.** While the `frost-blade` look is on (Rimebrand lit), the app lights a person sprite's
  weapon in cold blue; don't save `lit` for it.
- **Company colours are automatic.** A company member wearing a sprite stands on the company's black disc with the
  gold rim, and their own symbol in the badge. Don't colour the base yourself. A company's rank-and-file are a
  squad's `troops` (names without numbers) and wear its `livery` colours on their person sprites.
- Faces: only the front edge of the head shows from above (visor, nose, beard, tusks). Check the preview.


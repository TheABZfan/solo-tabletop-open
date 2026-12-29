/**
 * People: top-down sprites for player characters, companions and other humanoids, in the same style
 * as the monsters. One template built from parts (body, armour, head, hair, weapon, shield, cloak),
 * so the GM can dress a character the way the sheet and the story say, and change it when the kit
 * changes. Facing up (north): only the top of the head shows, with a foreshortened face, visor, beard
 * or tusks at the front edge. Every drawing here is original.
 */

import { cubic, OUT, both, circle, dark, f, glow, light, line, mix, path, radial, rot, scales, shaggy, spikes, taper, wave } from './kit'
import type { Colors, Drawn, Opts, Pt } from './kit'
import { isLying } from './pose'
import { BUILD_VALUES, bodyOf, bodyPath, buildName, laid, womanly } from './bodies'
import { CLOSED_HELMS, METAL_HELMS, NECKED_HELMS, NEW_HELMS, aventail, gorget, helmOf, knightHelm, plateArm, plateDefs, plateShoulder, plateTorso } from './plate'
import { coif, mailArm, mailRings, mailTorso, surcoat, surcoatBelt } from './mail'
import { ARMOURY, armouryArm, armouryBehind, armouryDefs, armouryShoulder, armouryTorso, isArmoury } from './armoury'
import { garbArm, garbBehind, garbMantle, garbCollar, garbDefs, garbShoulders, garbTorso, isSoft } from './garb'
import { ANCESTRY_HEADS, ANCESTRY_IDS, ANCESTRY_LOWERS, ANCESTRY_TAILS, ANCESTRY_WINGS, ancestryBehind, ancestryColors, ancestryWings, ancestryDefs, ancestryHead, centaurOf, earsOf, isAncestryHead, partsOf, STOCK_COAT } from './ancestries'
import { HIDES_FACE, HIDES_HAIR, WEAR, WEAR_HATS, WRAPS, cloakHood, isWear, wearArm, wearArms, wearBehind, wearCollar, wearHat, wearShoulders, wearTorso, wrapOver } from './seasonwear'
import { FEATHERS, MORE_HATS, MORE_HELMS, featherOn, hatColours, moreHat } from './headgear'
import { LEGION_ARMOUR, LEGION_HELMS, isLegion, legionArm, legionArms, legionBehind, legionHelmSize, legionShoulder, legionTorso, togaDrape } from './legion'
import { LEATHER_LORICAS, loricaSkirt, loricaSkirtLaid } from './lorica'
import { LIGHT_ITEMS } from './chattels'
import { type Hold, BACK_GEAR, CRESTS, MARKS, OFFHAND, PAULDRONS, PEOPLE_WEAPONS, SHIELDS, SHIELD_FACES, SHIELD_SIZES, backGear, backShield, canOneHand, crestOf, floatingShield, heldShield, inOneHand, markSvg, shieldDefs, twoHanded, weaponOf } from './gear'

export { PEOPLE_WEAPONS }

export const PEOPLE_SLOTS: Record<string, string> = {
  armour: 'Armour, coat or robe (the main colour)',
  metal: 'Plain steel (helm, bands, shield)',
  trim: 'Trim, edging and marks',
  cloak: 'Cloak or hood',
  cloakTrim: 'Cloak edging',
  fur: 'Fur collar',
  skin: 'Skin',
  hair: 'Hair and beard',
  blade: 'Blade or weapon head',
  grip: 'Grips, hafts, stocks and leather',
  glow: 'Glow (a lit weapon, a construct’s core)',
  shield: 'Shield face (painted shields; patterns use the trim colour too)',
  plume: 'Helm plume',
  coat: 'A centaur’s horse body or an anadi’s spider body (else the ancestry’s own)',
  shirt: 'Shirt or blouse (under a vest or a bodice, and a sundress’s sleeves)',
  hat: 'Whatever is on the head, any colour: every hat, hood, crown and helmet (left alone: felt and hoods take the cloak colour, straw is straw, linen white, crowns gold, helmets steel)',
  hatBand: 'The hat’s band, ribbon, lace, spots or jewels',
  feather: 'The feather in the hat',
  wrap: 'A scarf, shawl, short cape or blanket round the shoulders (else the cloak edging)'
}

/** Everyday clothes colours beyond the dyes above: the main colour, then the cloak or hat. */
const EVERYDAY: Record<string, [string, string]> = {
  oat: ['#cbbb98', '#7a6a50'],
  cream: ['#e2d8c0', '#8a5a3a'],
  grey: ['#7c7c78', '#4a4c50'],
  charcoal: ['#3e3e40', '#5a4a3a'],
  brown: ['#5e4430', '#3a2a1e'],
  rust: ['#9a4e2a', '#4a3424'],
  ochre: ['#b8862e', '#5a3e22'],
  forest: ['#2e4a30', '#5a4430'],
  teal: ['#2e6a6a', '#2a3a44'],
  sky: ['#7a9cc0', '#e2d8c0'],
  navy: ['#26304e', '#5a3a2a'],
  plum: ['#5e3050', '#2e2234'],
  rose: ['#c07a80', '#6a4a3a'],
  saffron: ['#d8a030', '#7a3a22']
}

/** A full set of person colours from a main clothes colour and a second one (cloak, hat, headscarf). */
export function everydayColours([main, second]: [string, string], trim?: string): Colors {
  const t = trim ?? (lum(main) > 0.55 ? dark(main, 0.5) : light(main, 0.55))
  return { armour: main, metal: '#8a8e94', trim: t, cloak: second, cloakTrim: lum(second) > 0.5 ? dark(second, 0.35) : light(second, 0.35), fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' }
}
function lum(h: string): number {
  const n = parseInt(h.slice(1), 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

export const PEOPLE_PRESETS: Record<string, Colors> = {
  steel: { armour: '#6a7078', metal: '#8a9098', trim: '#b89a5a', cloak: '#4a2a1e', cloakTrim: '#8a6a3a', fur: '#6a5038', skin: '#d8a888', hair: '#5a3a22', blade: '#c8ccd2', grip: '#5a3a1e', glow: '#ffb54a' },
  /** The Thornwick Blacks: black coat and scale, gold trim. */
  blacks: { armour: '#1e1c1c', metal: '#5c6068', trim: '#d9a93a', cloak: '#2c2725', cloakTrim: '#d9a93a', fur: '#6a5038', skin: '#e2b49a', hair: '#56381f', blade: '#b8c4cc', grip: '#4a2e1a', glow: '#4fb4ff' },
  leather: { armour: '#6a4a2e', metal: '#7a7e84', trim: '#3a2a1a', cloak: '#3a4a2e', cloakTrim: '#2a3420', fur: '#7a6048', skin: '#c89070', hair: '#2a1e14', blade: '#c0c4ca', grip: '#4a2e1a', glow: '#9aff6a' },
  robes: { armour: '#3a2e5a', metal: '#8a8070', trim: '#c8a84a', cloak: '#2a2240', cloakTrim: '#c8a84a', fur: '#5a4a3a', skin: '#e0b090', hair: '#8a4a2a', blade: '#b0a890', grip: '#5a3a1e', glow: '#b08aff' },
  iron: { armour: '#34363a', metal: '#4a4c52', trim: '#d0a040', cloak: '#2c2725', cloakTrim: '#d9a93a', fur: '#6a5038', skin: '#e8e4d8', hair: '#2a2a2a', blade: '#7a7e86', grip: '#5a3a1e', glow: '#cfe8ff' },
  // everyday clothes (commoners): the main colour, trim, cloak or headscarf
  linen: { armour: '#b8a888', metal: '#8a8e94', trim: '#7a6a4a', cloak: '#6a5a40', cloakTrim: '#8a7a5a', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  russet: { armour: '#7a4a2a', metal: '#8a8e94', trim: '#c8a060', cloak: '#4a3a2a', cloakTrim: '#8a6a3a', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  woad: { armour: '#3e5a8a', metal: '#8a8e94', trim: '#d8c8a0', cloak: '#2a3a5a', cloakTrim: '#8a9ab8', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  madder: { armour: '#8a2e26', metal: '#8a8e94', trim: '#e0c890', cloak: '#5a2a22', cloakTrim: '#b8865a', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  weld: { armour: '#c8a03a', metal: '#8a8e94', trim: '#6a4a2a', cloak: '#7a5a2a', cloakTrim: '#4a3a1e', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  moss: { armour: '#4e6a3a', metal: '#8a8e94', trim: '#c8b080', cloak: '#34482a', cloakTrim: '#8a9a5a', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  sable: { armour: '#2a2628', metal: '#8a8e94', trim: '#a8a8b0', cloak: '#1e1a1c', cloakTrim: '#6a6a72', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  finery: { armour: '#5a2a5a', metal: '#8a8e94', trim: '#d8b040', cloak: '#2a1a3a', cloakTrim: '#d8b040', fur: '#7a6048', skin: '#d8a888', hair: '#5a3a22', blade: '#b8bcc2', grip: '#5a3a1e', glow: '#ffd36a' },
  // more everyday colours (any other colour: give the armour, cloak, hat and wrap slots a #rrggbb)
  ...Object.fromEntries(Object.entries(EVERYDAY).map(([k, v]) => [k, everydayColours(v)]))
}

/** Shield and plume colours for the presets (otherwise the shield takes the cloak, the plume the cloak edging). */
const GEAR_COLOURS: Record<string, { shield?: string; plume?: string }> = {
  steel: { shield: '#7a2a24', plume: '#b8322a' },
  blacks: { shield: '#1e1c1c', plume: '#d9a93a' },
  leather: { shield: '#4a5a34' },
  robes: { shield: '#3a2e5a' },
  iron: { shield: '#34363a', plume: '#d0a040' }
}
for (const [k, p] of Object.entries(PEOPLE_PRESETS)) {
  p.shield ??= GEAR_COLOURS[k]?.shield ?? p.cloak
  p.plume ??= GEAR_COLOURS[k]?.plume ?? p.cloakTrim
  p.coat ??= STOCK_COAT
  p.shirt ??= '#e4d8bc'
  p.hat ??= p.cloak
  p.hatBand ??= p.trim
  p.feather ??= p.plume
  p.wrap ??= p.cloakTrim
}

export const PEOPLE_OPTIONS = {
  body: { values: ['person', 'construct', 'empty'], default: 'person', help: 'A person, an iron construct (golem, vault guardian), or empty: a suit of armour walking by itself, with a light in its visor (glow colour)' },
  build: { values: BUILD_VALUES, default: 'auto', help: 'Build: skinny, average, built (muscular), stout, obese, or huge (a giant of a person). Clothes and armour fit whichever it is. auto: the ancestry’s, else average. (slim, normal and broad are old names for skinny, average and built)' },
  figure: { values: ['auto', 'man', 'woman'], default: 'auto', help: 'A man’s or a woman’s body (auto: a woman’s in a dress, else a man’s)' },
  bare: { values: ['none', 'chest', 'sleeveless'], default: 'none', help: 'Bare skin instead of the armour: chest (stripped to the waist: wrestlers, rowers, smiths, barbarians; a woman keeps a chest wrap), sleeveless (bare arms and shoulders in a sleeveless top, or a sleeveless dress with armour dress)' },
  armour: { values: ['plate', 'scale', 'mail', 'brigandine', 'leather', 'studded', 'hide', 'padded', 'coat', 'robe', 'clothes', 'dress', ...WEAR, 'toga', ...ARMOURY, ...LEGION_ARMOUR], default: 'mail', help: 'What covers the body (everyday clothes for every season: shirt (shirtsleeves, bare forearms), vest (a waistcoat over a shirt), smock (a farmer’s long smock), winter-coat (long wool coat, fur collar, cuffs and hem), sundress (laced bodice, short blouse sleeves, full skirt)): plate, scale, mail, brigandine; leather (hardened, stitched), studded (leather with studs), hide (furs and skins), padded (a quilted gambeson); coat, robe, clothes (a tunic), dress (bodice and a full skirt); breastplate (a light harness: mail shirt and shoulders, a steel plate over breast and back), half-plate (plate back and shoulders, mail sleeves and skirt), splint (steel strips on leather), chain-shirt (short mail shirt over a tunic in the cloak colour), lamellar (laced rows of small plates, trim-coloured lacing), o-yoroi (lacquered lamellar with broad shoulder boards, hanging skirt panels and a bow knot), lattice (crossed steel bands on leather), leaf (overlapping leaf plates, elven), coral (grown coral plates, sea folk); in the old Roman manner, over a tunic in the armour colour and without a cloak unless you add one: segmented (steel hoops), segmented-broad (few wide hoops, big back plates), segmented-scaled (scale shoulders), segmented-leather, segmented-parade (brass and steel, white strips); muscle-cuirass (an officer’s, with a sash), cuirass-field (plain, belted), cuirass-leather, cuirass-eagle (a gilt eagle), cuirass-lion (lion-mask shoulders)' },
  surcoat: { default: false, help: 'A cloth surcoat over the armour (shield colour, trim edging, the cloak mark on the back when there is no cloak)' },
  apron: { default: false, help: 'An apron over the clothes (cooks, smiths, innkeepers, maids)' },
  scale: { default: false, help: 'Plate faced with small scales (dragon-hide)' },
  helm: { values: ['visor-down', 'visor-up', 'open', 'great', 'bascinet', 'sallet', 'barbute', 'kettle', 'nasal', 'cap', 'coif', 'hood', 'hat', 'straw-hat', 'kerchief', ...WEAR_HATS, ...MORE_HATS, ...MORE_HELMS, ...LEGION_HELMS, 'none'], default: 'none', help: 'Head, any of it in the hat colour. Helms: visor-down, visor-up, open, great (flat-topped), bascinet (pointed snout), sallet (long tail), barbute (T-face), kettle (wide brim), nasal, morion (swept brim, high comb), burgonet (peak, plated neck), spectacle-helm (eye guards), spired-helm (cloth-wrapped cone), legion-helm (legionary’s, broad neck guard), officer-helm (raised brow), cap (steel), coif (mail). Hats: hat (felt), straw-hat, sun-hat, tricorne, cavalier (wide, one side pinned up), hunter-cap (long peak), beret, turban, wizard-hat, flat-cap, wool-cap, fur-hat, bonnet, linen-cap, chaperon, kerchief, bandana, hood, fur-hood, crown, circlet, laurel (wreath), beast-pelt (a wolf or bear mask and hide, fur colour)' },
  hair: { values: ['short', 'cropped', 'curls', 'shoulder', 'long', 'braid', 'bun', 'topknot', 'bald'], default: 'short', help: 'Hair' },
  ancestry: { values: ['none', ...ANCESTRY_IDS], default: 'none', help: 'Beast-headed and other folk (2e ancestries and their 5e cousins): sets the head, ears, tail, wings, lower body, build and skin/fur/feather colours, which you can still change one by one. tengu, aarakocra, catfolk, kitsune, ratfolk, kholo (gnoll), shoony, kobold, lizardfolk, nagaji, tripkee, vanara, minotaur, centaur, anadi, automaton, poppet, conrasu, goloma, fleshwarp, leshy, ghoran, sprite, strix, azarketi, goblin, skeleton, fetchling, dhampir, nephilim, dragonblood' },
  head: { values: ['human', 'dragon', ...ANCESTRY_HEADS], default: 'human', help: 'Head: human-like; dragon (dragonborn); bird (beak), cat, fox, rat, hyena, dog, lizard, kobold, frog, bull (great horns), snake (hooded), monkey, spider (many eyes), skull, leaf (leshy), flower, doll (button eyes), automaton (glowing eye band), conrasu (light in bark), goloma (many eyes), fleshwarp. skin is the fur, feathers or scales; hair the mane, crest or markings' },
  tail: { values: ['auto', 'none', ...ANCESTRY_TAILS], default: 'auto', help: 'A tail: cat, fox (kitsune; see tails), rat, lizard, kobold, bull (tufted), monkey, feathers (a fan), hyena, dog. auto: the ancestry’s' },
  tails: { min: 1, max: 9, default: 1, help: 'How many fox tails (kitsune)' },
  wings: { values: ['auto', 'none', ...ANCESTRY_WINGS], default: 'auto', help: 'Wings from the shoulders: feathered (hair colour, or coat), bat, insect (a sprite’s, in the glow colour). auto: the ancestry’s' },
  lower: { values: ['auto', ...ANCESTRY_LOWERS], default: 'auto', help: 'The lower body: person, horse (a centaur: stands on a horse’s body in the coat colour; the token’s size decides how big: Large for a monster centaur, Medium for a player-character or playable-ancestry centaur), spider (an anadi: eight legs and an abdomen). auto: the ancestry’s' },
  horns: { values: ['none', 'curled', 'swept', 'small'], default: 'none', help: 'Horns on the head (tieflings and the like)' },
  beard: { values: ['none', 'short', 'full'], default: 'none', help: 'A beard (shows at the front edge)' },
  tusks: { default: false, help: 'Tusks (orcs and the like)' },
  ears: { values: ['round', 'pointed', 'long', 'fin'], default: 'round', help: 'Pointed ears for elves and the like, long ears (goblins), fins (sea folk); bare heads only' },
  weapon: { values: PEOPLE_WEAPONS, default: 'longsword', help: 'In hand' },
  shield: { values: SHIELDS, default: 'none', help: 'A shield: heater, kite (long), round (wooden), targe (studded leather), buckler (small steel), tower (big), oval, or floating beside them (an animated shield)' },
  shieldSize: { values: SHIELD_SIZES, default: 'normal', help: 'How big the shield is' },
  shieldFace: { values: SHIELD_FACES, default: 'auto', help: 'The shield face: steel, wood, leather, painted plain (shield colour), or painted in two colours (shield and trim): halved, quartered, diagonal, chevron, band, cross, saltire, bordure, checky. auto suits the shape' },
  oneHanded: { default: false, help: 'Hold a two-handed weapon (greatsword, greataxe, maul, glaive, crossbow...) in the right hand alone, so the left arm can take a shield or an off-hand weapon (not a bow)' },
  shieldOn: { values: ['arm', 'back'], default: 'arm', help: 'The shield on the left arm, or slung on the back (always on the back with a two-handed weapon, unless it is held one-handed)' },
  offhand: { values: OFFHAND, default: 'none', help: 'A second weapon or a light in the left hand (when no shield is on the arm)' },
  back: { values: BACK_GEAR, default: 'auto', help: 'On the back: a quiver (auto with a bow or crossbow), a pack with a bedroll, a bedroll, a sheathed blade, or none' },
  pauldrons: { values: PAULDRONS, default: 'auto', help: 'Shoulder pieces: auto (suits the armour), layered plates, round, spiked, or none' },
  crest: { values: CRESTS, default: 'none', help: 'On a helm: a plume (plume colour), a ridge, horns, wings, or a stiff horsehair brush in the plume colour (front to back; crosswise: side to side, a centurion’s)' },
  feather: { values: FEATHERS, default: 'none', help: 'A feather in any hat, hood, helm or bare hair, in the feather colour: single, pair, ostrich (big and curling), fan (three spread), long (a pair of barred pheasant tails), peacock (two with eyes)' },
  lit: { default: false, help: 'The weapon glows (a magic blade woken)' },
  cloak: { values: ['plain', 'fur', 'torn', 'hooded', 'short', 'none'], default: 'plain', help: 'Cloak: plain, with a fur collar, torn, hooded (the hood down on the back), short (to the waist), or none' },
  wrap: { values: WRAPS, default: 'none', help: 'Round the shoulders, in the wrap colour: a scarf (tails down the back), a shawl (fringed), a mantle (a short cape, a rain cape), a blanket (striped wool), a fur-wrap' },
  mark: { values: MARKS, default: 'none', help: 'A mark in the trim colour on the cloak’s back (or the chest of a construct): hand, sun, horn, star, kettle, or any company symbol' },
  shieldMark: { values: MARKS, default: 'none', help: 'A mark on the shield (the same marks as the cloak)' }
} as const

const mark = markSvg

/** Arm from shoulder to hand: upper arm, elbow, forearm, hand. */
function arm(sh: Pt, el: Pt, hand: Pt, upper: string, fore: string, cop: string, glove: string, w: number): string {
  const m1: Pt = [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 - 2]
  const m2: Pt = [(el[0] + hand[0]) / 2, (el[1] + hand[1]) / 2]
  return (
    path(taper([sh, m1, m1, el], w, w * 0.86), upper, OUT, 1.1) +
    path(taper([el, m2, m2, hand], w * 0.86, w * 0.72), fore, OUT, 1.1) +
    `<circle cx="${f(el[0])}" cy="${f(el[1])}" r="${f(w * 0.42)}" fill="${cop}" stroke="${OUT}" stroke-width="0.9"/>` +
    `<circle cx="${f(hand[0])}" cy="${f(hand[1])}" r="${f(w * 0.44)}" fill="${glove}" stroke="${OUT}" stroke-width="1"/>`
  )
}

/** The legs of someone lying face down: trousers, greaves or a long skirt, and boots. */
function lyingLegs(armour: string, c: Colors, id: string, k: number, iron: boolean): string {
  const metal = iron || armour === 'plate' || armour === 'half-plate'
  // under a legion's tunic the legs are bare, in sandals
  const cloth = metal ? `url(#${id}m)` : isLegion(armour) ? c.skin : dark(c.armour, armour === 'mail' || armour === 'chain-shirt' ? 0.5 : 0.32)
  const boot = metal ? dark(c.metal, 0.2) : dark(c.grip, 0.3)
  const leg = (pts: [Pt, Pt, Pt, Pt], turn: number): string => {
    const [x, y] = pts[3]
    return (
      rot(`<ellipse cx="${f(x)}" cy="${f(y + 6)}" rx="${f(6.6 * k)}" ry="${f(11 * k)}" fill="${boot}" stroke="${OUT}" stroke-width="1.2"/>`, turn, x, y) +
      path(taper(pts, 21 * k, 12 * k), cloth, OUT, 1.4) +
      line(`M${[0.15, 0.3, 0.45, 0.6].map((t) => cubic(pts, t)).map(([a, b]) => `${f(a - 3)} ${f(b)}`).join(' L')}`, light(metal ? c.metal : isLegion(armour) ? c.skin : c.armour, 0.2), 1.6, 'opacity="0.45"')
    )
  }
  let g = leg([[100 - 10 * k, 118], [100 - 16 * k, 138], [100 - 22 * k, 152], [100 - 25 * k, 172]], 24) + leg([[100 + 10 * k, 118], [100 + 24 * k, 138], [100 + 40 * k, 142], [100 + 22 * k, 166]], 32)
  // a robe or a gown covers them to the ankle
  if (['robe', 'dress', 'sundress', 'smock', 'toga'].includes(armour))
    g += path(`M${f(100 - 25 * k)} 110 Q${f(100 - 36 * k)} 140 ${f(100 - 40 * k)} 164 Q${f(100 - 24 * k)} 160 ${f(100 - 14 * k)} 168 Q100 160 ${f(100 + 12 * k)} 169 Q${f(100 + 22 * k)} 161 ${f(100 + 33 * k)} 163 Q${f(100 + 32 * k)} 138 ${f(100 + 25 * k)} 110 Z`, `url(#${id}a)`, OUT, 1.4) +
      line(`M${f(100 - 12 * k)} 124 Q${f(100 - 18 * k)} 146 ${f(100 - 20 * k)} 160 M100 126 L${f(100 - 1)} 162 M${f(100 + 12 * k)} 124 Q${f(100 + 18 * k)} 144 ${f(100 + 20 * k)} 160`, dark(c.armour, 0.4), 1.3, 'opacity="0.6"')
  return g
}

const dropOwn = (h: Hold | undefined, x: number, y: number, turn: number): string =>
  h ? `<g transform="translate(${f(x - h.pivot[0])} ${f(y - h.pivot[1])}) rotate(${turn} ${f(h.pivot[0])} ${f(h.pivot[1])})">${h.w}</g>` : ''

/** What they held, on the ground beside them. */
function droppedGear(o: Opts, weapon: string, shield: boolean, c: Colors, id: string): string {
  const drop = (kind: string, x: number, y: number, turn: number): string => {
    const w = kind === 'none' ? null : weaponOf(kind, c, id, false, 0, true)
    return w ? `<g transform="translate(${f(x - w.pivot[0])} ${f(y - w.pivot[1])}) rotate(${turn} ${f(w.pivot[0])} ${f(w.pivot[1])})">${w.w}</g>` : ''
  }
  const off = String(o.offhand ?? 'none')
  return (
    (shield ? `<g transform="translate(47 26)">${backShield(String(o.shield), String(o.shieldSize ?? 'normal'), String(o.shieldFace ?? 'auto'), String(o.shieldMark ?? 'none'), c, id, 0)}</g>` : '') +
    drop(weapon, 46, 122, -14) +
    (shield ? '' : drop(off, 150, 150, 40))
  )
}

/** Pieces drawn by hand for one figure alone, laid in with a person's own parts so they breathe, turn and fall with them. */
export interface OwnParts {
  defs?: string
  /** Glows under everything. */
  under?: string
  /** Behind the body, over a tail and under the cloak. */
  behind?: string
  /** In the right hand (or both), and in the left: on the ground they lie dropped beside the body. */
  held?: Hold
  off?: Hold
  /** Over the back and shoulders, under the head. */
  back?: string
  /** Instead of the head, and on top of whichever head there is. */
  head?: string
  onHead?: string
  /** Over everything (left out on the ground). */
  over?: string
}

export function drawPerson(c0: Colors, o0: Opts, phase: number, own: OwnParts = {}): Drawn {
  const id = 'pp'
  // an ancestry fills in the parts and colours the GM left alone
  const parts = partsOf(o0)
  const c = parts.ancestry !== 'none' ? ancestryColors(parts.ancestry, c0) : c0
  const o: Opts = parts.ancestry !== 'none' ? { ...o0, head: parts.head, ears: parts.ears, horns: parts.horns, build: parts.build } : o0
  const animalHead = isAncestryHead(parts.head)
  const lowerBody = parts.lower
  const construct = o.body === 'construct'
  const bare = construct ? 'none' : String(o.bare ?? 'none')
  const asked = String(o.armour ?? 'mail')
  const gown = asked === 'dress' || asked === 'sundress'
  const armour = construct ? 'iron' : bare === 'chest' || (bare === 'sleeveless' && !gown) ? 'clothes' : asked
  const weapon = String(o.weapon ?? 'longsword')
  // a suit of armour with nobody in it: always a closed helm, and a light behind the visor
  const empty = o.body === 'empty'
  const helm = construct ? 'none' : empty && !CLOSED_HELMS.includes(String(o.helm)) ? 'great' : String(o.helm ?? 'none')
  // everything on the body is drawn at one width and fitted to the body after (a construct is just scaled)
  const k = construct ? ({ huge: 1.16, built: 1.08, skinny: 0.88 }[buildName(o.build)] ?? 1) * 1.06 : 1
  const X = (dx: number): number => 100 + dx * k
  const lit = !!o.lit
  const shieldKind = String(o.shield ?? 'none')
  const shieldSize = String(o.shieldSize ?? 'normal')
  const shieldFace = String(o.shieldFace ?? 'auto')
  const realShield = shieldKind !== 'none' && shieldKind !== 'floating'
  // a two-handed weapon leaves no hand for a shield (it is slung on the back), unless it is held in one hand
  const oneHanded = !!o.oneHanded && canOneHand(weapon)
  const bothHands = twoHanded(weapon) && !oneHanded
  const shieldOnBack = realShield && (o.shieldOn === 'back' || bothHands)
  // on the ground: arms flung out, legs behind, what they held dropped beside them
  const lying = isLying() && lowerBody === 'person'
  const onArm = realShield && !shieldOnBack && !lying
  const offKind = onArm || lying ? 'none' : String(o.offhand ?? 'none')
  const off = lying ? null : (own.off ?? (offKind !== 'none' && !bothHands ? weaponOf(offKind, c, id, lit, phase, true) : null))
  const defs =
    radial(`${id}a`, c.armour, { cx: '42%', cy: '30%', r: '75%', lift: construct ? 0.3 : 0.22 }) +
    radial(`${id}m`, c.metal, { cx: '38%', cy: '28%', r: '70%', lift: 0.45, drop: 0.4 }) +
    radial(`${id}k`, c.cloak, { cx: '50%', cy: '10%', r: '95%', lift: 0.12 }) +
    radial(`${id}h`, c.hair, { cx: '45%', cy: '30%', r: '70%' }) +
    radial(`${id}s`, c.skin, { cx: '45%', cy: '30%', r: '70%' }) +
    scales(`${id}sc`, light(c.armour, 0.32), 4.6, 3.8, 0.8) +
    mailRings(id, c) +
    glow(`${id}g`, c.glow, '#ffffff') +
    shieldDefs(id) +
    garbDefs(id, c) +
    plateDefs(id, c) +
    armouryDefs(id, c) +
    (LEATHER_LORICAS.includes(armour) ? radial(`${id}lo`, c.grip, { cx: '38%', cy: '28%', r: '75%', lift: 0.3, drop: 0.3 }) : '') +
    ancestryDefs(id, c) +
    `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark(c.blade, 0.15)}"/><stop offset="0.5" stop-color="${light(c.blade, lit ? 0.55 : 0.35)}"/><stop offset="1" stop-color="${dark(c.blade, 0.25)}"/></linearGradient>`
  const s: string[] = []
  const u: string[] = []
  const upright = bodyOf(o)
  const B = lying ? laid(upright) : upright
  // cloth and mail lie on the body; leather and quilting stand off it a little; plates are their own shape
  const cloth = !construct && ['clothes', 'dress', 'robe', 'coat', 'toga', ...WEAR].includes(armour)
  const links = !construct && ['mail', 'chain-shirt', 'breastplate'].includes(armour)
  const lite = cloth || (!construct && ['leather', 'studded', 'padded', 'hide'].includes(armour))
  const close = lite || links
  const deep = (B.y1 - B.y0) / 43
  const [bx, by] = construct ? [1, 1] : cloth ? [B.sw / 41.5, deep] : links ? [Math.max(B.sw, B.hw) / 32, deep] : lite ? [(B.sw + 6) / 48, deep + 1 / 43] : [Math.pow(B.sw / 33, 0.85), Math.pow((upright.y1 - upright.y0) / 29.5, 0.7)]
  const y0 = close ? B.y0 : 88 - (87.3 - B.y0) * 0.7
  // plate has a shape of its own; other hard armour is drawn on the body, its shoulder pieces standing off it
  const plated = armour === 'plate' || armour === 'half-plate'
  const hard = !construct && !close && !plated
  const fit = (g: string, wide = 1): string => (!construct && g ? `<g transform="translate(100 ${f(y0)}) scale(${(bx * wide).toFixed(3)} ${by.toFixed(3)}) translate(-100 -87)">${g}</g>` : g)
  const onBody = (g: string): string => `<g transform="translate(100 ${f(B.y0)}) scale(${(Math.max(B.sw, B.hw) / 29.5).toFixed(3)} ${deep.toFixed(3)}) translate(-100 -87)">${g}</g>`
  const skirts = Math.min(1.2, Math.max(0.82, (B.hw + 10) / B.sw))
  const hips = Math.max(1, (B.hw + 3) / B.sw)
  const outline = bodyPath(B, lite ? 1 : links ? 1.05 : 1.12)
  const breathe = 1 + 0.018 * wave(phase)
  const sway = wave(phase, 0.15)
  const tilt = 2.2 * wave(phase, 0.25)
  const plateLike = armour === 'plate' || armour === 'scale' || armour === 'brigandine'
  const brigOrScale = armour === 'scale' || armour === 'brigandine'
  const pattern = (d: string): string => {
    if ((armour === 'plate' && o.scale) || armour === 'scale') return path(d, `url(#${id}sc)`, 'none', 0)
    if (armour === 'mail') return path(d, `url(#${id}ml)`, 'none', 0)
    return ''
  }

  if (lying) s.push(droppedGear(o, weapon, realShield && !shieldOnBack, c, id) + dropOwn(own.held, 46, 122, -14) + dropOwn(own.off, 158, 146, 40) + lyingLegs(armour, c, id, construct ? k : Math.min(1.25, Math.max(0.8, B.hw / 24)), construct))

  // ---- a tail, a spider's legs (under the cloak)
  if (!construct) {
    const behind = ancestryBehind({ ...parts, lower: lowerBody }, c, id, phase)
    // a tail (or a spider's abdomen) starts where this body ends
    s.push(behind && lowerBody !== 'horse' ? `<g transform="translate(0 ${f(Math.min(0, B.y1 - 126))})">${behind}</g>` : behind)
  }

  if (own.behind) s.push(own.behind)

  // ---- cloak, hanging behind (none on a centaur's or a spider's body)
  const cloak = (construct && o.cloak === undefined) || lowerBody === 'horse' || lowerBody === 'spider' ? 'none' : String(o.cloak ?? 'plain')
  if (cloak !== 'none') {
    const cloakFrom = s.length
    const xl = X(-40)
    const xr = X(40)
    const hem: Pt[] = []
    const n = cloak === 'torn' ? 9 : 8
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const x = X(-47 + 94 * t) + 2.5 * wave(phase, t * 0.6)
      const y = 122 + (cloak === 'short' ? 6 : 30) * Math.pow(Math.sin(t * Math.PI), 0.7) + (cloak === 'torn' ? (i % 2 ? -9 : 3) : 0) + 2 * wave(phase, 0.3 + t * 0.5)
      hem.push([x, y])
    }
    const first = hem[0]
    const last = hem[n]
    const d = `M${f(xr)} 100 Q${f(xr + 8 * k)} 108 ${f(last[0])} ${f(last[1])} L${hem.slice().reverse().slice(1).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Q${f(xl - 8 * k)} 108 ${f(xl)} 100 Z`
    s.push(path(d, `url(#${id}k)`, OUT, 1.4))
    if (cloak !== 'short') {
      // folds, each ending just short of the hem wherever it hangs
      const fold = (dx: number, dy: number, out: number): string => {
        const x = X(dx + out) + sway * (out ? 2 : 1)
        const i = Math.max(1, hem.findIndex((p) => p[0] >= x))
        const [a, b] = [hem[i - 1], hem[i]]
        const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) - 4
        return `M${f(X(dx))} ${dy} Q${f(X(dx + out * 0.67) + sway)} ${f((dy + y) / 2 + 2)} ${f(x)} ${f(y)}`
      }
      s.push(line(`${fold(-16, 122, -6)} ${fold(0, 124, 0)} ${fold(16, 122, 6)}`, dark(c.cloak, 0.5), 1.3, 'opacity="0.6"'))
    }
    if (cloak !== 'torn') s.push(line(`M${f(first[0] + 2)} ${f(first[1] - 3)} L${hem.slice(1, n).map((p) => `${f(p[0])} ${f(p[1] - 2.2)}`).join(' L')} L${f(last[0] - 2)} ${f(last[1] - 3)}`, c.cloakTrim, 2.4))
    if (o.mark && o.mark !== 'none' && !construct && cloak !== 'short') s.push(mark(String(o.mark), 100 + sway, 140, 9, c.trim))
    if (!construct) s.splice(cloakFrom, s.length, `<g transform="translate(100 ${f(y0)}) scale(${f(Math.max(B.sw, B.hw) / 40)} ${f(by * 0.94 + 0.08)}) translate(-100 -87)">${s.slice(cloakFrom).join('')}</g>`)
  }

  // ---- a construct's core glows through the chest grille (seen at the front)
  if (construct) u.push(`<circle cx="100" cy="92" r="${f(30 + 3 * wave(phase))}" fill="url(#${id}g)" opacity="${f(0.35 + 0.1 * wave(phase, 0.3))}"/>`)

  // ---- the weapon
  const held = lying ? null : own.held ?? weaponOf(weapon, c, id, lit, phase, onArm || !!off)
  const hold = held && oneHanded ? inOneHand(held, onArm || !!off) : held
  const turn = hold ? hold.turn + tilt : 0
  const turnPt = (p: Pt): Pt => {
    if (!hold) return p
    const a = (turn * Math.PI) / 180
    const dx = p[0] - hold.pivot[0]
    const dy = p[1] - hold.pivot[1]
    return [hold.pivot[0] + dx * Math.cos(a) - dy * Math.sin(a), hold.pivot[1] + dx * Math.sin(a) + dy * Math.cos(a)]
  }
  if (hold && (LIGHT_ITEMS as readonly string[]).includes(weapon) && hold.glowAt) {
    const [g] = hold.glowAt
    u.push(rot(`<circle cx="${f(g[0])}" cy="${f(g[1])}" r="${f(24 + 2 * wave(phase))}" fill="#ffd36a" opacity="0.16"/>`, turn, hold.pivot[0], hold.pivot[1]))
  }
  if (hold) {
    if (lit && hold.glowAt) {
      const [g, rx, ry] = hold.glowAt
      u.push(rot(`<ellipse cx="${f(g[0])}" cy="${f(g[1])}" rx="${f(rx + 2 * wave(phase))}" ry="${f(ry)}" fill="url(#${id}g)" opacity="${f(0.55 + 0.12 * wave(phase, 0.5))}"/>`, turn, hold.pivot[0], hold.pivot[1]))
      u.push(`<circle cx="100" cy="90" r="${f(84 + 3 * wave(phase))}" fill="${c.glow}" opacity="0.07"/>`)
    }
    s.push(rot(hold.w, turn, hold.pivot[0], hold.pivot[1]))
  }
  // an off-hand weapon: the right-hand drawing mirrored into the left hand
  const offTurn = off ? -(off.turn + tilt * 0.7) : 0
  const offPivot: Pt = off ? [200 - off.pivot[0], off.pivot[1]] : [0, 0]
  if (off) {
    if (lit && off.glowAt) {
      const [g, rx, ry] = off.glowAt
      u.push(rot(`<ellipse cx="${f(200 - g[0])}" cy="${f(g[1])}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${id}g)" opacity="0.5"/>`, offTurn, offPivot[0], offPivot[1]))
    }
    if (offKind === 'torch' || (LIGHT_ITEMS as readonly string[]).includes(offKind)) {
      const [g] = off.glowAt ?? [[128, 50]]
      u.push(rot(`<circle cx="${f(200 - g[0])}" cy="${f(g[1])}" r="${f(26 + 2 * wave(phase))}" fill="url(#${id}fl)"/>`, offTurn, offPivot[0], offPivot[1]))
    }
    s.push(rot(`<g transform="translate(200 0) scale(-1 1)">${off.w}</g>`, offTurn, offPivot[0], offPivot[1]))
  }
  if (hold && weapon === 'torch' && hold.glowAt) {
    const [g] = hold.glowAt
    u.push(rot(`<circle cx="${f(g[0])}" cy="${f(g[1])}" r="${f(30 + 2 * wave(phase))}" fill="url(#${id}fl)"/>`, turn, hold.pivot[0], hold.pivot[1]))
  }

  // ---- arms
  const metalArms = armour === 'plate' || armour === 'iron' || armour === 'half-plate'
  const skin = `url(#${id}s)`
  const la = legionArms(armour, c, id)
  const wa = bare !== 'none' ? { upper: skin, fore: skin, cop: c.skin, glove: skin } : (la ?? wearArms(armour, c, id))
  const upper = wa?.upper ?? (metalArms ? `url(#${id}m)` : `url(#${id}a)`)
  const fore = wa?.fore ?? `url(#${id}a)`
  const cop = wa?.cop ?? (armour === 'iron' ? c.trim : metalArms ? light(c.metal, 0.1) : dark(c.armour, 0.15))
  const glove = wa?.glove ?? (metalArms ? c.metal : armour === 'robe' || armour === 'clothes' || armour === 'dress' ? `url(#${id}s)` : dark(c.grip, 0.1))
  const shieldL: Pt = shieldKind === 'buckler' ? [76, 72] : [76, 74]
  const offHand = (): Pt => {
    const h = off!.hands[1]
    const p: Pt = [200 - h[0], h[1]]
    const a = (offTurn * Math.PI) / 180
    const dx = p[0] - offPivot[0]
    const dy = p[1] - offPivot[1]
    return [offPivot[0] + dx * Math.cos(a) - dy * Math.sin(a), offPivot[1] + dx * Math.sin(a) + dy * Math.cos(a)]
  }
  // an empty hand hangs at the front of its shoulder
  const restL = !lying && !onArm && !off && !hold
  const restR = !lying && !hold
  const rest = (side: number): Pt => (construct ? [100 + 26 * side, 98] : [100 + 0.84 * B.sw * side, B.y0 + (close ? 0.5 : -5)])
  const flung = construct ? 46 * k : B.sw + 13
  const handL: Pt = lying ? [100 - flung, 62] : restL ? rest(-1) : onArm ? shieldL : off ? offHand() : turnPt(hold!.hands[0])
  const handR: Pt = lying ? [110 + flung, 128] : restR ? rest(1) : turnPt(hold!.hands[1])
  const aw = construct ? 19 * k : B.arm * (lite ? 1 : links || isLegion(armour) ? 1.12 : 1.33)
  const elbow = (sh: Pt, h: Pt, out: number): Pt => [(sh[0] + h[0]) / 2 + out, (sh[1] + h[1]) / 2 + 2]
  const shx = construct ? 28 * k : 0.84 * B.sw
  const shL: Pt = [100 - shx, 98]
  const shR: Pt = [100 + shx, 98]
  const bend = close ? 4 : 7 * k
  const eL = elbow(shL, handL, -bend)
  const eR = elbow(shR, handR, bend)
  s.push(arm(shL, eL, handL, upper, fore, cop, glove, aw))
  s.push(arm(shR, eR, handR, (bare === 'none' && la?.upperR) || upper, (bare === 'none' && la?.foreR) || fore, cop, glove, aw))
  s.push(legionArm(armour, c, eL, handL, aw) + legionArm(armour, c, eR, handR, aw))
  for (const [sh, e, h, resting] of [[shL, eL, handL, restL], [shR, eR, handR, restR]] as [Pt, Pt, Pt, boolean][]) {
    // cuffs and rolled sleeves would crowd a hand at rest
    if (bare !== 'none' || (lite && resting)) continue
    if (isSoft(armour)) s.push(garbArm(armour, c, e, h, aw))
    if (isWear(armour)) s.push(wearArm(armour, c, e, h, aw, sh))
  }
  if (armour === 'plate') s.push(plateArm(c, eL, handL, aw) + plateArm(c, eR, handR, aw))
  if (armour === 'mail' && !construct) s.push(mailArm(id, c, shL, eL, handL, aw) + mailArm(id, c, shR, eR, handR, aw))
  if (isArmoury(armour)) s.push(armouryArm(armour, c, id, shL, eL, handL, aw) + armouryArm(armour, c, id, shR, eR, handR, aw))
  if (armour === 'plate' && o.scale) {
    const fa = (e: Pt, h: Pt): string => path(taper([e, [(e[0] * 2 + h[0]) / 3, (e[1] * 2 + h[1]) / 3], [(e[0] + h[0] * 2) / 3, (e[1] + h[1] * 2) / 3], h], aw * 0.75, aw * 0.6), `url(#${id}sc)`, 'none', 0)
    s.push(fa(eL, handL) + fa(eR, handR))
  }
  // a crossbow or bow sits over the hands
  if (hold?.over) s.push(rot(hold.w, turn, hold.pivot[0], hold.pivot[1]))

  s.push(fit(garbBehind(armour, c, X, phase), skirts))
  s.push(fit(wearBehind(armour, c, X, phase), skirts))
  s.push(isLegion(armour) ? (lying ? loricaSkirtLaid(armour, c, B, id) : loricaSkirt(armour, c, B, phase, id)) : fit(legionBehind(armour, c, X, phase, id), skirts))
  if (isArmoury(armour)) s.push(fit(armouryBehind(armour, c, X, phase, id), links ? Math.min(1, (B.hw + 3) / B.sw) : 1))

  // ---- a skirt: full, flaring out round the hips (behind the arms and body)
  if (armour === 'dress' || armour === 'sundress') {
    const hem: Pt[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      hem.push([X(-38 + 76 * t) + 1.5 * wave(phase, t), 128 + 12 * Math.sin(t * Math.PI) + (i % 2 ? 1.5 : -1)])
    }
    const d = `M${f(X(32))} 104 Q${f(X(42))} 112 ${f(hem[10][0])} ${f(hem[10][1])} L${hem.slice().reverse().slice(1).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Q${f(X(-42))} 112 ${f(X(-32))} 104 Z`
    const skirtFrom = s.length
    s.push(path(d, `url(#${id}a)`, OUT, 1.3))
    s.push(line(`M${f(X(-20))} 122 Q${f(X(-24))} 130 ${f(X(-26))} 136 M100 126 L100 140 M${f(X(20))} 122 Q${f(X(24))} 130 ${f(X(26))} 136`, dark(c.armour, 0.3), 1, 'opacity="0.6"'))
    s.push(line(`M${f(hem[0][0] + 2)} ${f(hem[0][1] - 2.5)} L${hem.slice(1, 10).map((p) => `${f(p[0])} ${f(p[1] - 2.5)}`).join(' L')} L${f(hem[10][0] - 2)} ${f(hem[10][1] - 2.5)}`, c.trim, 1.6, 'opacity="0.85"'))
    s.splice(skirtFrom, s.length, `<g transform="translate(100 0) scale(${hips.toFixed(3)} 1) translate(-100 0)">${fit(s.slice(skirtFrom).join(''))}</g>`)
  }

  // ---- body and shoulders (breathing)
  s.push(`<g transform="translate(100 106) scale(${f(breathe)}) translate(-100 -106)">`)
  const torso = `M${f(X(-34))} 106 Q${f(X(-34))} 88 100 88 Q${f(X(34))} 88 ${f(X(34))} 106 Q${f(X(32))} 128 100 130 Q${f(X(-32))} 128 ${f(X(-34))} 106 Z`
  if (construct) s.push(path(torso, `url(#${id}a)`, OUT, 1.6))
  else {
    s.push(path(outline, bare !== 'none' ? skin : armour === 'plate' ? `url(#${id}m)` : `url(#${id}a)`, OUT, 1.5))
    if (links) s.push(path(outline, `url(#${id}ml)`, 'none', 0))
    if (hard) s.push(pattern(outline))
    if (B.belly && cloth) s.push(`<ellipse cx="94" cy="${f(B.hy)}" rx="${f(B.hw * 0.6)}" ry="12" fill="${light(bare !== 'none' ? c.skin : c.armour, 0.4)}" opacity="0.16"/>`)
  }
  const detailFrom = s.length
  if (bare !== 'none') {
    if (bare === 'chest' && womanly(o)) s.push(path(`M50 101 Q100 105 150 101 L150 112 Q100 116 50 112 Z`, c.shirt ?? '#e4d8bc', OUT, 1) + line('M80 105 Q100 108 120 106 M78 109 Q100 112 121 109.6', dark(c.shirt ?? '#e4d8bc', 0.3), 0.8, 'opacity="0.6"'))
    if (bare === 'chest') s.push(path(`M${f(X(-46))} 122 Q100 126 ${f(X(46))} 122 L${f(X(46))} 134 L${f(X(-46))} 134 Z`, dark(c.armour, 0.3), OUT, 1) + line(`M${f(X(-46))} 122.6 Q100 126.6 ${f(X(46))} 122.6`, c.grip, 2.4))
    if (bare === 'sleeveless') s.push(path(`M${f(X(-22))} 88 Q${f(X(-19))} 100 ${f(X(-27))} 110 L${f(X(-30))} 121.5 Q${f(X(-18))} 129 100 130 Q${f(X(18))} 129 ${f(X(30))} 121.5 L${f(X(27))} 110 Q${f(X(19))} 100 ${f(X(22))} 88 Q100 86 ${f(X(-22))} 88 Z`, `url(#${id}a)`, OUT, 1.4) + both(line(`M${f(X(-20.4))} 90 Q${f(X(-17.4))} 101 ${f(X(-25.4))} 111`, c.trim, 1.6, 'opacity="0.9"')))
  }
  if (!links && !hard) s.push(pattern(torso))
  if (isSoft(armour) && bare === 'none') s.push(garbTorso(armour, c, X, torso, id))
  if (isWear(armour) && bare === 'none') s.push(wearTorso(armour, c, X))
  if (armour === 'plate') s.push(plateTorso(c, X, id))
  if (isArmoury(armour)) s.push(armouryTorso(armour, c, X, torso, id))
  if (bare === 'none') s.push(legionTorso(armour, c, X, id))
  const wearsSurcoat = !!o.surcoat && !construct
  if (armour === 'mail' && !wearsSurcoat) s.push(mailTorso(c, X))
  if (armour === 'brigandine') {
    let rivets = ''
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) rivets += `<circle cx="${f(X(-18 + i * 12))}" cy="${f(100 + j * 9)}" r="0.9" fill="${light(c.metal, 0.3)}"/>`
    s.push(rivets)
  }
  if (brigOrScale || armour === 'iron') s.push(line('M100 112 L100 128', light(c.armour, 0.3), 1.2, 'opacity="0.7"'))
  if (armour === 'clothes' && bare === 'none') s.push(line(`M${f(X(-30))} 112 Q100 124 ${f(X(30))} 112`, c.trim, 1.6, 'opacity="0.8"'))
  if (armour === 'dress' && bare === 'none') s.push(line(`M${f(X(-24))} 92 Q100 100 ${f(X(24))} 92`, c.trim, 1.8, 'opacity="0.9"') + line(`M${f(X(-30))} 110 Q100 116 ${f(X(30))} 110`, dark(c.armour, 0.3), 1.4, 'opacity="0.8"'))
  if (o.apron) {
    // an apron hanging at the front, ties round the waist
    s.push(path(`M${f(X(-16))} 90 Q100 86 ${f(X(16))} 90 L${f(X(18))} 106 Q100 110 ${f(X(-18))} 106 Z`, '#e8e0cc', OUT, 0.9))
    s.push(line(`M${f(X(-18))} 104 Q${f(X(-30))} 108 ${f(X(-32))} 114 M${f(X(18))} 104 Q${f(X(30))} 108 ${f(X(32))} 114`, '#d8ceb4', 1.4))
  }
  // shoulders
  const pd = `M${f(X(-46))} 108 Q${f(X(-50))} 86 ${f(X(-28))} 82 Q${f(X(-14))} 90 ${f(X(-16))} 112 Q${f(X(-32))} 122 ${f(X(-46))} 108 Z`
  // from here on, things that may stand out past the body
  const overFrom = s.length
  if (armour === 'toga' && bare === 'none') s.push(togaDrape(c, X, id))
  if (wearsSurcoat) s.push(surcoat(c, X, mark, cloak === 'none' ? String(o.mark ?? 'none') : 'none', phase) + (armour === 'mail' ? surcoatBelt(c, X) : ''))
  const pk = construct ? 'auto' : String(o.pauldrons ?? 'auto')
  const spike = (x: number, y: number, ang: number, len: number): string => {
    const a = (ang * Math.PI) / 180
    const nx = -Math.sin(a) * 2.6
    const ny = Math.cos(a) * 2.6
    return path(`M${f(x + nx)} ${f(y + ny)} L${f(x + Math.cos(a) * len)} ${f(y + Math.sin(a) * len)} L${f(x - nx)} ${f(y - ny)} Z`, light(c.metal, 0.15), OUT, 0.7)
  }
  let seams = ''
  if (cloth || links) {
    // sleeves: a seam where each is set in, a lit crown, and what shows of the body underneath
    const two = armour === 'vest' || armour === 'sundress'
    const sc = bare !== 'none' ? c.skin : two ? light(c.armour, 0.62) : c.armour
    const q = B.sw
    const [ya, yb] = [B.y0 + 2, B.y0 + 20]
    if (two && bare === 'none') seams += both(path(`M${f(100 - q * 0.74)} ${f(ya)} Q${f(100 - q * 0.6)} ${f((ya + yb) / 2)} ${f(100 - q * 0.8)} ${f(yb)} L${f(100 - q - 6)} ${f(yb)} L${f(100 - q - 6)} ${f(ya - 4)} Z`, sc, OUT, 1))
    else seams += both(line(`M${f(100 - q * 0.75)} ${f(ya)} Q${f(100 - q * 0.6)} ${f((ya + yb) / 2)} ${f(100 - q * 0.8)} ${f(yb - 1)}`, dark(sc, 0.45), bare !== 'none' ? 0.9 : 1.1, 'opacity="0.6"'))
    seams += both(`<ellipse cx="${f(100 - q * 0.87)}" cy="${f(B.y0 + 10)}" rx="${f(q * 0.075)}" ry="4.6" fill="${light(sc, 0.5)}" opacity="0.38"/>`)
    const m = B.muscle ?? 0
    const ink = dark(sc, 0.4)
    if (m) seams += both(line(`M${f(100 - q * 0.14)} ${f(B.y0 + 22)} Q${f(100 - q * 0.5)} ${f(B.y0 + 20)} ${f(100 - q * 0.44)} ${f(B.y0 + 27)} M${f(100 - q * 0.62)} ${f(B.y0 + 1)} Q${f(100 - q * 0.42)} ${f(B.y0 + 8)} ${f(100 - q * 0.36)} ${f(B.y0 + 17)}`, ink, 1.1, `opacity="${bare !== 'none' ? 0.6 : 0.4}"`))
    else if (bare !== 'none' && !B.soft) seams += both(line(`M${f(100 - q * 0.5)} ${f(B.y0 + 17)} Q${f(100 - q * 0.42)} ${f(B.y0 + 24)} ${f(100 - q * 0.2)} ${f(B.y0 + 22)}`, ink, 0.9, 'opacity="0.5"'))
    if (bare !== 'none') seams += B.soft ? both(line(`M${f(100 - B.hw * 0.9)} ${f(B.hy + 3)} Q${f(100 - B.hw * 0.6)} ${f(B.hy + 7)} ${f(100 - B.hw * 0.3)} ${f(B.hy + 5)}`, ink, 1, 'opacity="0.5"')) : line(`M100 ${f(B.y0 + 23)} L100 ${f(B.y1 - 6)}`, ink, 1, 'opacity="0.5"')
  }
  if (pk === 'round' || (pk === 'spiked' && (cloth || links))) {
    // round domed plates with a rolled edge and rivets
    let r = ''
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.72 + i * 0.13)
      r += `<circle cx="${f(X(-31) + Math.cos(a) * 12.5 * k)}" cy="${f(98 + Math.sin(a) * 12.5)}" r="1.1" fill="${light(c.metal, 0.4)}" stroke="${OUT}" stroke-width="0.3"/>`
    }
    s.push(both(`<circle cx="${f(X(-31))}" cy="98" r="${f(16 * k)}" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.4"/>` + `<circle cx="${f(X(-31))}" cy="98" r="${f(14.6 * k)}" fill="none" stroke="${light(c.metal, 0.3)}" stroke-width="1" opacity="0.7"/>` + r + `<ellipse cx="${f(X(-35))}" cy="93" rx="4.5" ry="2.6" fill="#ffffff" opacity="0.25" transform="rotate(-30 ${f(X(-35))} 93)"/>`))
  } else if (pk === 'layered') {
    // overlapping lames, the outermost lowest
    let l = path(pd, `url(#${id}m)`, OUT, 1.4)
    for (let i = 0; i < 3; i++) {
      const dx = i * 4.5 * k
      l += path(`M${f(X(-46) + dx)} ${108 - i * 1.5} Q${f(X(-50) + dx)} ${86 + i * 1.5} ${f(X(-28) + dx * 0.4)} ${82 + i * 2.5} Q${f(X(-24) + dx * 0.3)} ${84 + i * 2.5} ${f(X(-27) + dx * 0.3)} ${88 + i * 2.5} Q${f(X(-44) + dx)} ${91 + i * 1.5} ${f(X(-41.5) + dx)} ${110 - i * 1.5} Z`, i % 2 ? dark(c.metal, 0.08) : light(c.metal, 0.08), OUT, 0.8)
      l += line(`M${f(X(-44.5) + dx)} ${106 - i * 1.5} Q${f(X(-47.5) + dx)} ${88 + i * 1.5} ${f(X(-29) + dx * 0.4)} ${84 + i * 2.5}`, light(c.metal, 0.45), 0.7, 'opacity="0.7"')
    }
    l += `<circle cx="${f(X(-38))}" cy="88" r="1" fill="${c.trim}"/><circle cx="${f(X(-42))}" cy="100" r="1" fill="${c.trim}"/>`
    s.push(both(l))
  } else if (cloth || links) {
    // cloth and mail lie on the shoulders: no pieces of their own
  } else if (pk === 'none') {
    // no shoulder pieces: just the shoulders under the armour
    s.push(both(path(pd, dark(c.armour, 0.06), OUT, 1.2)))
  } else if (armour === 'iron') {
    // great round iron shoulders with brass rivets
    let r = ''
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.75 + i * 0.12)
      r += `<circle cx="${f(X(-31) + Math.cos(a) * 13 * k)}" cy="${f(98 + Math.sin(a) * 13)}" r="1.4" fill="${c.trim}" stroke="${OUT}" stroke-width="0.4"/>`
    }
    s.push(both(`<circle cx="${f(X(-31))}" cy="98" r="${f(17 * k)}" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.4"/>` + r))
    if (o.mark && o.mark !== 'none') s.push(mark(String(o.mark), 100, 120, 7, c.trim))
  } else if (isLegion(armour)) {
    s.push(both(legionShoulder(armour, c, X, pd, id)))
  } else if (isArmoury(armour)) {
    s.push(both(armouryShoulder(armour, c, X, k, pd, id)))
  } else if (armour === 'plate' && pk === 'auto') {
    s.push(both(plateShoulder(c, X, k, pd, id, !!o.scale)))
  } else if (plateLike) {
    s.push(both(path(pd, `url(#${id}a)`, OUT, 1.4) + pattern(pd) + (line(`M${f(X(-45))} 104 Q${f(X(-46))} 90 ${f(X(-29))} 86`, `url(#${id}m)`, 3) + line(`M${f(X(-42))} 112 Q${f(X(-30))} 119 ${f(X(-18))} 112`, c.metal, 2.2))))
  } else if (armour === 'hide') {
    s.push(garbMantle(c, k, phase))
  } else if (isWear(armour)) {
    s.push(both(wearShoulders(armour, c, X, pd)))
  } else if (isSoft(armour)) {
    s.push(both(garbShoulders(armour, c, X, k, pd)))
  } else {
    s.push(both(path(pd, dark(c.armour, 0.06), OUT, 1.2) + (armour === 'coat' || armour === 'leather' ? line(`M${f(X(-44))} 106 Q${f(X(-44))} 90 ${f(X(-28))} 86`, c.trim, 1.4, 'opacity="0.8"') : '')))
  }
  if (pk === 'spiked') s.push(both(spike(X(-44), 96, 200, 9) + spike(X(-40), 88, 225, 8) + spike(X(-44), 105, 175, 7)))
  if (!construct) {
    const over = s.splice(overFrom).join('')
    const inner = s.splice(detailFrom).join('')
    if (plated) s.push(fit(inner))
    else s.push(`<clipPath id="${id}bc"><path d="${outline}"/></clipPath><g clip-path="url(#${id}bc)">${close ? fit(inner) : onBody(inner)}${seams}</g>` + (lite && !cloth ? '' : path(outline, 'none', OUT, 1.5)))
    s.push(hard ? `<g transform="translate(100 ${f(y0)}) scale(0.95 0.88) translate(-100 ${f(-y0)})">${fit(over)}</g>` : fit(over))
  }
  s.push('</g>')

  // ---- a cloak's hood lying on the back, then a scarf, shawl, short cape, blanket or fur round the shoulders
  if (cloak === 'hooded' && !HIDES_FACE.includes(helm) && helm !== 'chaperon') s.push(fit(cloakHood(c, sway, id)))
  const wrap = construct ? 'none' : String(o.wrap ?? 'none')
  if (wrap !== 'none') s.push(fit(wrapOver(wrap, c, k, phase)))

  // ---- on the back: a quiver, a pack, a sheathed blade, a slung shield
  const backKind = construct ? 'none' : o.back === undefined || o.back === 'auto' ? (weapon === 'bow' || weapon === 'longbow' || weapon.includes('crossbow') ? 'quiver' : 'none') : String(o.back)
  if (backKind !== 'none') s.push(backGear(backKind, weapon, c, phase))
  if (shieldOnBack) s.push(backShield(shieldKind, shieldSize, shieldFace, String(o.shieldMark ?? 'none'), c, id, phase))

  // ---- wings, over the armour, cloak and back gear
  if (!construct) s.push(ancestryWings(parts, c, phase))

  if (own.back) s.push(own.back)

  // ---- neck, collar, hair behind the head
  const headFrom = s.length
  const helmed = METAL_HELMS.includes(helm)
  const closed = CLOSED_HELMS.includes(helm)
  // a mail coif under a cap or an open helm when wearing mail (or on its own)
  const underCoif = !construct && (helm === 'coif' || ((armour === 'mail' || armour === 'chain-shirt' || armour === 'breastplate') && ['cap', 'kettle', 'nasal', 'open'].includes(helm)))
  if (!construct && !HIDES_FACE.includes(helm) && wrap !== 'scarf') s.push(garbCollar(armour, c) + wearCollar(armour, c))
  if (!construct && (armour === 'plate' || armour === 'half-plate')) s.push(gorget(c, id))
  else if (underCoif) {
    // the coif is drawn with the head
  } else if (helmed && !NECKED_HELMS.includes(helm)) s.push(aventail(c, id, 98))
  else if (helmed && isLegion(armour)) s.push(path(shaggy(100, 101, 19.5, 17.5, 10, 0.05, 1), c.cloak, OUT, 1) + line('M84 106 Q100 118 116 106 M86 111 Q100 121 114 111', dark(c.cloak, 0.4), 1, 'opacity="0.7"'))
  else if (helmed) s.push(`<circle cx="100" cy="100" r="19" fill="${dark(c.armour, 0.25)}" stroke="${OUT}" stroke-width="1"/>`)
  if (cloak === 'fur') {
    const ruff = construct ? k : 0.5 + B.sw / 74
    s.push(path(shaggy(100, 104, 33 * ruff, 17, 16, 0.16, 2), c.fur, OUT, 1.1))
    s.push(path(shaggy(100, 103, 24 * ruff, 11, 12, 0.2, 5), light(c.fur, 0.15), 'none', 0, 'opacity="0.7"'))
  }
  const hairKind = String(o.hair ?? 'short')
  const hairBehind = !construct && !HIDES_HAIR.includes(helm) && !underCoif && !animalHead
  if (hairBehind && (hairKind === 'shoulder' || hairKind === 'long')) {
    const len = hairKind === 'long' ? 20 : 9
    let locks = ''
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.3 + (0.4 * i) / 4)
      const p0: Pt = [100 + Math.cos(a) * 12, 99 + Math.sin(a) * 12]
      const out: Pt = [100 + Math.cos(a) * (12 + len), 99 + Math.sin(a) * (12 + len)]
      const bend = (i % 2 ? 2 : -2) + 1.2 * wave(phase, i * 0.1)
      locks += path(taper([p0, [p0[0] + bend, p0[1] + len * 0.35], [out[0] - bend, out[1] - len * 0.3], out], 9, 3.5), `url(#${id}h)`, OUT, 0.7)
    }
    s.push(locks)
  }
  if (hairBehind && hairKind === 'bun') s.push(`<circle cx="100" cy="110" r="6.5" fill="url(#${id}h)" stroke="${OUT}" stroke-width="0.9"/>` + line('M95 108 Q100 112 105 108', dark(c.hair, 0.4), 0.8))
  if (hairBehind && hairKind === 'braid') {
    const sw = 1.5 * wave(phase, 0.2)
    s.push(
      path(taper([[100, 108], [102 + sw * 0.3, 124], [98 + sw * 0.6, 140], [100 + sw, 156]], 10, 4.5), `url(#${id}h)`, OUT, 1.1) +
        line(`M96 116 L104 120 M96 124 L104 128 M96.5 132 L103.5 136 M97 140 L103 144 M97.5 148 L102.5 151`, dark(c.hair, 0.45), 1) +
        `<circle cx="${f(100 + sw)}" cy="155" r="2.6" fill="${c.grip}" stroke="${OUT}" stroke-width="0.6"/>`
    )
  }

  // ---- head
  const beard = String(o.beard ?? 'none')
  const hy = 98
  // what is on the head has colours of its own
  const hc = hatColours(c, helm, PEOPLE_PRESETS[String(o.preset ?? '')])
  const idH = `${id}H`
  const crest = (): string => {
    const g = crestOf(String(o.crest), c, hy, phase)
    return (LEGION_HELMS as readonly string[]).includes(helm) ? legionHelmSize(g, hy) : g
  }
  // hats, a headscarf or a steel cap over a bare head (or over a beast's head)
  const hats = (): void => {
  if (helm === 'hat' || helm === 'straw-hat') {
    const straw = helm === 'straw-hat'
    const brim = straw ? hc.straw : dark(hc.felt, 0.1)
    const crown = straw ? dark(hc.straw, 0.1) : hc.felt
    const weave = dark(hc.straw, 0.28)
    s.push(`<circle cx="100" cy="${hy}" r="21" fill="${brim}" stroke="${OUT}" stroke-width="1.2"/>`)
    if (straw) s.push(`<circle cx="100" cy="${hy}" r="16.5" fill="none" stroke="${weave}" stroke-width="0.7" opacity="0.8"/><circle cx="100" cy="${hy}" r="19" fill="none" stroke="${weave}" stroke-width="0.6" opacity="0.6"/>`)
    s.push(`<circle cx="100" cy="${hy}" r="11.5" fill="${crown}" stroke="${OUT}" stroke-width="1"/>`)
    s.push(`<circle cx="100" cy="${hy}" r="11.5" fill="none" stroke="${hc.band}" stroke-width="1.8" opacity="0.9"/>`)
    s.push(`<ellipse cx="96" cy="${hy - 4}" rx="4" ry="2.4" fill="#ffffff" opacity="0.16"/>`)
  } else if (helm === 'kerchief') {
    s.push(path(`M87 ${hy - 1} Q87 ${hy - 13} 100 ${hy - 13} Q113 ${hy - 13} 113 ${hy - 1} Q113 ${hy + 11} 100 ${hy + 13} Q87 ${hy + 11} 87 ${hy - 1} Z`, `url(#${idH}k)`, OUT, 1.1))
    s.push(line(`M88 ${hy - 4} Q100 ${hy - 11} 112 ${hy - 4}`, light(hc.felt, 0.3), 1.2, 'opacity="0.7"'))
    s.push(path(`M96 ${hy + 12} L100 ${hy + 15} L104 ${hy + 12} L106 ${hy + 21} L101 ${hy + 17} L99 ${hy + 17} L94 ${hy + 21} Z`, dark(hc.felt, 0.1), OUT, 0.8))
  }
  if ((WEAR_HATS as readonly string[]).includes(helm)) s.push(wearHat(helm, hc, id, hy, phase))
  if ((MORE_HATS as readonly string[]).includes(helm)) s.push(moreHat(helm, hc, hy, phase))
  if (helm === 'cap') {
    s.push(path(`M88 ${hy + 4} Q86 ${hy - 13} 100 ${hy - 14} Q114 ${hy - 13} 112 ${hy + 4} Q100 ${hy + 9} 88 ${hy + 4} Z`, `url(#${idH}m)`, OUT, 1.2))
    s.push(path(`M90 ${hy - 6} Q100 ${hy - 17} 110 ${hy - 6} Q100 ${hy - 10} 90 ${hy - 6} Z`, light(hc.band, 0.1), OUT, 0.8))
    if (o.crest && o.crest !== 'none') s.push(crest())
  }
  }
  if (construct) {
    // a round iron head with a face plate at the front: two painted eyes
    s.push(`<circle cx="100" cy="${hy}" r="17" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.5"/>`)
    s.push(path('M86 90 Q100 76 114 90 Q100 86 86 90 Z', light(c.armour, 0.12), OUT, 1))
    s.push(`<circle cx="94" cy="85" r="2.2" fill="${c.skin}" stroke="${OUT}" stroke-width="0.6"/><circle cx="106" cy="85" r="2.2" fill="${c.skin}" stroke="${OUT}" stroke-width="0.6"/>`)
    s.push(both(`<circle cx="89" cy="${hy + 4}" r="1.6" fill="${c.trim}" stroke="${OUT}" stroke-width="0.4"/>`))
    s.push(`<ellipse cx="95" cy="${hy - 6}" rx="5" ry="3" fill="#ffffff" opacity="0.22" transform="rotate(-35 95 ${hy - 6})"/>`)
  } else if (animalHead) {
    // a beast's (or a doll's, a leshy's, an automaton's) head: helms and hats go on it, the muzzle or beak reaches out past them
    const ah = ancestryHead(parts.head, c, id, hy, phase)
    s.push(ah.back)
    if (helmed) {
      s.push(NEW_HELMS.includes(helm) ? helmOf(helm, hc, idH, hy, phase) : knightHelm(helm, hc, idH, hy))
      if (o.crest && o.crest !== 'none') s.push(crest())
    } else if (helm === 'hood') {
      s.push(path('M84 102 Q83 82 100 80 Q117 82 116 102 Q116 118 100 120 Q84 118 84 102 Z', `url(#${idH}k)`, OUT, 1.3))
      s.push(line('M90 92 Q100 86 110 92', light(hc.felt, 0.2), 1, 'opacity="0.6"'))
    } else if (underCoif) s.push(helm === 'coif' ? coif({ ...hc, armour: hc.mail }, idH, hy) : coif(c, id, hy))
    else hats()
    if (!helmed && !HIDES_HAIR.includes(helm) && helm !== 'kerchief' && !underCoif) s.push(ah.ears)
    s.push(ah.front + ah.horns)
  } else {
    const dragonHead = o.head === 'dragon'
    // what shows at the front edge: beard, tusks, nose
    const front: string[] = []
    if (beard !== 'none' && !closed) front.push(path(beard === 'full' ? 'M88 90 Q100 68 112 90 Z' : 'M90 90 Q100 73 110 90 Z', `url(#${id}h)`, OUT, 0.9))
    // the face shows as a sliver of skin under the hair, with a small nose
    const fy = beard !== 'none' ? 1.4 : 0
    if (!closed && !HIDES_FACE.includes(helm)) front.push(path(`M89.5 ${92 + fy} Q90 ${84.6 + fy} 97.7 ${83 + fy} Q98.7 ${80.6 + fy} 100 ${80.5 + fy} Q101.3 ${80.6 + fy} 102.3 ${83 + fy} Q110 ${84.6 + fy} 110.5 ${92 + fy} Z`, `url(#${id}s)`, OUT, 1))
    if (o.tusks && !closed) front.push(both(path('M95 88 Q93 83 94.5 79.5 Q96.4 83.5 97.4 87.5 Z', '#ece2c8', OUT, 0.6)))
    if (!dragonHead) s.push(front.join(''))
    if (underCoif && !dragonHead) s.push(helm === 'coif' ? coif({ ...hc, armour: hc.mail }, idH, hy) : coif(c, id, hy))
    if (helmed) {
      s.push(NEW_HELMS.includes(helm) ? helmOf(helm, hc, idH, hy, phase) : knightHelm(helm, hc, idH, hy))
      if (o.crest && o.crest !== 'none') s.push(crest())
    } else if (helm === 'hood') {
      s.push(path('M84 102 Q83 82 100 80 Q117 82 116 102 Q116 118 100 120 Q84 118 84 102 Z', `url(#${idH}k)`, OUT, 1.3))
      s.push(path('M89 88 Q100 80 111 88 Q100 85 89 88 Z', dark(hc.felt, 0.55), 'none', 0))
      s.push(line('M90 92 Q100 86 110 92', light(hc.felt, 0.2), 1, 'opacity="0.6"'))
      if (o.mark && o.mark !== 'none' && cloak === 'none') s.push(mark(String(o.mark), 100, 106, 6, c.trim))
    } else if (helm === 'fur-hood') {
      s.push(wearHat(helm, hc, id, hy, phase))
    } else if (dragonHead) {
      // a dragon-like head: frills sweeping back, a snout reaching forward, scales for skin
      const sk = c.skin
      s.push(both(path(taper([[92, 98], [88, 104], [86, 110], [87, 118]], 5, 1), dark(sk, 0.35), OUT, 0.8)))
      s.push(both(path(taper([[95, 102], [93, 108], [93, 113], [95, 120]], 4, 1), dark(sk, 0.25), OUT, 0.7)))
      s.push(path(`M87 ${hy + 2} Q86 ${hy - 12} 93 ${hy - 16} L95 ${hy - 26} Q100 ${hy - 31} 105 ${hy - 26} L107 ${hy - 16} Q114 ${hy - 12} 113 ${hy + 2} Q112 ${hy + 13} 100 ${hy + 14} Q88 ${hy + 13} 87 ${hy + 2} Z`, `url(#${id}s)`, OUT, 1.3))
      s.push(line(`M100 ${hy - 26} L100 ${hy + 10}`, dark(sk, 0.3), 1.1, 'opacity="0.6"'))
      let sc = ''
      for (let i = 0; i < 12; i++) sc += `<path d="M${f(92 + (i % 4) * 5.3)} ${f(hy - 8 + Math.floor(i / 4) * 6)} q2.6 2.6 5.2 0" fill="none" stroke="${dark(sk, 0.35)}" stroke-width="0.7" opacity="0.7"/>`
      s.push(sc)
      s.push(both(`<ellipse cx="91" cy="${hy - 9}" rx="2.4" ry="1.5" fill="#f0c040" stroke="${OUT}" stroke-width="0.6"/>`))
      s.push(both(`<circle cx="97.6" cy="${hy - 27}" r="0.9" fill="${OUT}"/>`))
    } else if (helm === 'coif') {
      // the coif alone
    } else {
      // bare head (or a steel cap) seen from above
      if (o.ears === 'pointed') s.push(both(path('M87 98 L78 92 L87 103 Z', `url(#${id}s)`, OUT, 0.7)))
      else if (o.ears === 'long' || o.ears === 'fin') s.push(earsOf(String(o.ears), c, id, hy, phase))
      const bald = hairKind === 'bald'
      s.push(path(circle(100, hy, 13), bald ? `url(#${id}s)` : hairKind === 'cropped' ? mix(c.skin, c.hair, 0.55) : `url(#${id}h)`, OUT, 1.3))
      if (hairKind === 'curls') {
        let curls = ''
        for (let i = 0; i < 14; i++) {
          const a = i * 2.4
          const r = 3 + (i % 4) * 2.4
          curls += `<circle cx="${f(100 + Math.cos(a) * r)}" cy="${f(hy + Math.sin(a) * r)}" r="2.3" fill="none" stroke="${dark(c.hair, 0.45)}" stroke-width="0.8" opacity="0.8"/>`
        }
        s.push(curls)
      } else if (hairKind === 'cropped') {
        let st = ''
        for (let i = 0; i < 26; i++) {
          const a = i * 2.39996
          const r = 10.5 * Math.sqrt((i + 0.5) / 26)
          st += `<circle cx="${f(100 + Math.cos(a) * r)}" cy="${f(hy + Math.sin(a) * r)}" r="0.7" fill="${c.hair}" opacity="0.7"/>`
        }
        s.push(st)
      }
      else if (hairKind === 'braid') {
        // slicked back from the brow: strands sweep from the front edge to where the braid starts
        s.push(line(`M93 ${hy - 11} Q91 ${hy} 96 ${hy + 11} M100 ${hy - 13} L100 ${hy + 12} M107 ${hy - 11} Q109 ${hy} 104 ${hy + 11} M89 ${hy - 6} Q88 ${hy + 3} 93 ${hy + 10} M111 ${hy - 6} Q112 ${hy + 3} 107 ${hy + 10}`, dark(c.hair, 0.4), 0.9, 'opacity="0.75"'))
        s.push(line(`M96 ${hy - 10} Q95 ${hy} 98 ${hy + 9} M104 ${hy - 10} Q105 ${hy} 102 ${hy + 9}`, light(c.hair, 0.25), 0.7, 'opacity="0.5"'))
        s.push(`<ellipse cx="100" cy="${hy + 11}" rx="4" ry="2.4" fill="${dark(c.hair, 0.2)}" stroke="${OUT}" stroke-width="0.6"/>`)
      } else if (hairKind === 'topknot') s.push(`<circle cx="100" cy="${hy + 3}" r="4.6" fill="url(#${id}h)" stroke="${OUT}" stroke-width="0.9"/>`)
      else if (!bald) s.push(line(`M91 ${hy - 4} Q100 ${hy - 8} 109 ${hy - 4} M90 ${hy + 3} Q100 ${hy - 1} 110 ${hy + 3}`, dark(c.hair, 0.35), 1, 'opacity="0.6"'))
      if (bald) s.push(`<ellipse cx="96" cy="${hy - 5}" rx="4" ry="2.6" fill="#ffffff" opacity="0.22"/>`)
      hats()
    }
  }

  // ---- nobody inside: two lights in the visor, out when it falls
  if (empty && !lying) {
    const [ey, q] = helm === 'great' ? [hy - 14.4, 4.8 + 0.5 * wave(phase)] : [hy - 9.5, 4.2 + 0.5 * wave(phase)]
    s.push(both(`<ellipse cx="93" cy="${f(ey)}" rx="${f(q)}" ry="${f(q * 0.62)}" fill="${c.glow}" opacity="0.45"/><ellipse cx="93" cy="${f(ey)}" rx="2.9" ry="1.5" fill="${light(c.glow, 0.55)}"/>`))
  }

  // ---- a feather, in whatever is on the head
  const feather = String(o.feather ?? 'none')
  if (!construct && feather !== 'none') s.push(featherOn(feather, helm, c, hy, phase))

  // ---- horns (tieflings and the like), over hair and hats alike
  const hornKind = String(o.horns ?? 'none')
  if (!construct && hornKind !== 'none') {
    const hc = '#3e302c'
    const h =
      hornKind === 'curled'
        ? path(taper([[90, 92], [84, 92], [80, 100], [84, 106]], 4.6, 1.4), hc, OUT, 0.8)
        : hornKind === 'swept'
          ? path(taper([[91, 92], [87, 98], [84, 106], [83, 116]], 4.4, 1), hc, OUT, 0.8)
          : path(taper([[92, 92], [90, 94], [89, 97], [89, 99]], 4, 1.4), hc, OUT, 0.8)
    s.push(both(h + line('M90 93 L86 96', light(hc, 0.3), 0.6, 'opacity="0.6"')))
  }

  if (own.head) s.splice(headFrom, s.length, own.head)
  if (own.onHead) s.push(own.onHead)

  // ---- shield
  const sm = String(o.shieldMark ?? 'none')
  if (onArm) s.push(heldShield(shieldKind, shieldSize, shieldFace, sm, c, id, shieldL, tilt, phase))
  else if (shieldKind === 'floating') {
    const fs = floatingShield(sm, c, id, phase)
    u.push(fs.under)
    s.push(fs.body)
  }
  if (own.over && !lying) s.push(own.over)
  // lying down, the head is ahead of the shoulders, turned to one side
  if (lying) s.splice(headFrom, s.length, `<g transform="translate(0 -23) rotate(-14 100 98)">${s.slice(headFrom).join('')}</g>`)
  const headDefs = construct || helm === 'none' ? '' : radial(`${idH}s`, c.skin, { cx: '45%', cy: '30%', r: '70%' }) + radial(`${idH}m`, hc.metal, { cx: '38%', cy: '28%', r: '70%', lift: 0.45, drop: 0.4 }) + radial(`${idH}k`, hc.felt, { cx: '50%', cy: '10%', r: '95%', lift: 0.12 }) + (helm === 'coif' ? mailRings(idH, { ...hc, armour: hc.mail }) : '')
  const drawn = { defs: defs + headDefs + (own.defs ?? ''), body: lying ? `<g transform="translate(0 -16)">${s.join('')}</g>` : s.join(''), under: (own.under ?? '') + u.join('') }
  return lowerBody === 'horse' && !construct ? centaurOf(drawn, c, phase) : drawn
}

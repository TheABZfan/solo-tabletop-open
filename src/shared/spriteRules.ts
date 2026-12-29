/**
 * Sprite rules: every token on a battlemap gets a sprite, picked by fixed rules so nobody has to
 * remember. The picture comes from (in order) the sheet look the player chose, the GM's own sprite, then
 * this file's automatic recipe. Whatever the picture, the map draws the base from the token's own
 * size, rims it in the side colour, and company colours/liveries win over both.
 *
 * Pure functions only: main (Table.view) and the GM tools call them.
 */

import { CREATURES, matchCreature, resolveCreature } from './creatureArt'
import { bleedOf, type Bleed, type BleedKind } from './bleed'
import { FOLK_RACE_WORDS, FOLK_WORDS, WOMAN_RE, wholeWords, folkRecipe, likelyWoman, nameSeed, seasonOfWords } from './folk'
import { VEHICLE_MATCH } from './creatures/vehicles'
import { AIRSHIP, BOAT_MATCH } from './vehicleRides'
import { parseCell } from './grid'
import { facingToward, sizeSquares, type TokenSize } from './geometry'
import { kinBuilds, pickBuild } from './creatures/bodies'
import { describedAnimal, herdCoat, suggestAnimal, type AnimalLook } from './creatures/animalNames'
import { ANCESTRIES, ancestryOf, ancestryPalette, isAncestryHead } from './creatures/ancestries'
import type { Opts } from './creatures/kit'
import type { ArtRecipe, CreatureArt } from './tokenArt'
import { golemKind, namedLook } from './monsterNames'
import { armedByWords, heldFromAttacks, readLook, type LookReading } from './spriteWords'
import { ONE_HANDED, OFFHAND, PEOPLE_WEAPONS, twoHanded } from './creatures/gear'
import { groupKit, handsWith, lookOf, weaponsInName } from './groupKit'

export interface AutoRecipe {
  template: string
  preset?: string
  colors?: Record<string, string>
  options?: Opts
  /** People on a disc, everything else on a square. */
  baseShape: 'disc' | 'square'
  /** Why this recipe (shown to the GM). */
  reason: string
}

export interface TokenFacts {
  name: string
  /** Creature type from the rules library or the GM ("humanoid", "beast", "undead"...). */
  type?: string
  /** A named NPC card's kin/look words ("half-orc", "dwarf", "elf woman in grey robes"...). */
  look?: string
  /** The ancestry, heritage or species on its sheet ("Tengu", "Skyborn Tengu"). */
  ancestry?: string
  /** The season on the campaign calendar (spring, summer, autumn, winter): townsfolk dress for it. */
  season?: string
  /** The attack names on its linked sheet ("Bale-hook", "Heavy crossbow"): what it carries when the words name nothing. */
  attacks?: string[]
  /** One of the party: an unsaid build stays the usual one, not one from the mix. */
  party?: boolean
}

/** The rank-and-file number in a token's name: "Bandit 3", "Bandit (3)", "Goblin #2". */
export function rankNumber(name: string): number | undefined {
  const m = /(?:\(|#|\s)(\d{1,3})\)?\s*$/.exec(name.trim())
  return m ? Number(m[1]) : undefined
}

/** The name without its rank number: all "Bandit (n)" share one recipe. */
export function groupName(name: string): string {
  return name
    .trim()
    .replace(/\s*(?:\(|#)?\d{1,3}\)?\s*$/, '')
    .trim()
}

/** Names compare without case, spaces, titles' numbers or a rank number. */
export function groupKey(name: string): string {
  return groupName(name).replace(/\s+/g, ' ').toLowerCase()
}

/** Hair and beard for the second to sixth of a group (the first has the usual ones). */
const HEADS: [string, string][] = [['cropped', 'full'], ['bun', 'none'], ['bald', 'full'], ['curls', 'none'], ['shoulder', 'short']]

/**
 * Hair and beard from the rank number, so Bandit 3 always looks like Bandit 3. `own` is what their kin
 * always have (a goblin's bald head, a dwarf's beard).
 */
export function vary(o: Opts, n: number | undefined, own: Opts = {}): Opts {
  const head = HEADS[(lookOf(n) ?? 0) - 1]
  return head ? { ...o, hair: head[0], beard: head[1], ...(own.hair ? { hair: own.hair } : {}), ...(own.beard ? { beard: own.beard } : {}) } : o
}

const SKIN = ['#e8bfa0', '#d8a888', '#c08a64', '#8a5a3a', '#5e3a24', '#e0b394']
const HAIR = ['#2a1e14', '#56381f', '#8a5a2a', '#141010', '#a8a090', '#7a3e22']

/** Skin and hair for the nth of a group: varied, but stable. */
export function varyColors(n: number | undefined): Record<string, string> {
  const i = lookOf(n)
  return i ? { skin: SKIN[5 - i], hair: HAIR[(i + 1) % HAIR.length] } : {}
}

/** The words, the kind of group (its members' different kit), the colours, the usual look. */
type PersonRule = [RegExp, string, string, Opts, Record<string, string>?]

/** A legion's colours: red wool and shields, steel and brass. An officer's cuirass is bronze; the household guard's cloth is purple. */
const LEGION_RED = { armour: '#8a2a22', metal: '#9aa0a6', trim: '#c8a048', cloak: '#7a241e', cloakTrim: '#c8a048', shield: '#8a2620', plume: '#b02a22' }
/** Mail and scale show their own metal, not the red of the tunic. */
const LEGION_MAIL = { ...LEGION_RED, armour: '#7e858d' }
const LEGION_SCALE = { ...LEGION_RED, armour: '#a8823e' }
const LEGION_BRONZE = { ...LEGION_RED, metal: '#b8863a' }
const LEGION_PURPLE = { ...LEGION_RED, armour: '#4e2a5a', cloak: '#3e2048', shield: '#4a2656', plume: '#e8e0d0' }

/** Humanoids by what they are (the name or the NPC card). First match wins. */
const PEOPLE: PersonRule[] = (
  [
    // an army in the old Roman manner, by rank
    [/centurions?/, 'legion-officer', 'steel', { armour: 'scale', helm: 'legion-helm', crest: 'crosswise', weapon: 'gladius', offhand: 'vine-staff', cloak: 'plain', build: 'built' }, LEGION_SCALE],
    [/(military )?tribunes?/, 'legion-officer', 'steel', { armour: 'cuirass-field', helm: 'officer-helm', crest: 'brush', weapon: 'spatha', cloak: 'none' }, LEGION_RED],
    [/legat(us|es?)/, 'legion-officer', 'steel', { armour: 'muscle-cuirass', helm: 'officer-helm', crest: 'brush', weapon: 'spatha', cloak: 'plain' }, LEGION_BRONZE],
    [/praetorians?/, 'legion-guard', 'steel', { armour: 'segmented', helm: 'officer-helm', crest: 'brush', weapon: 'gladius', shield: 'scutum', cloak: 'plain', build: 'built' }, LEGION_PURPLE],
    [/aquilifers?|signifers?|eagle-?bearers?/, 'legion-officer', 'steel', { armour: 'scale', helm: 'beast-pelt', weapon: 'eagle-standard', shield: 'round', shieldFace: 'winged', shieldSize: 'small', cloak: 'none' }, LEGION_SCALE],
    [/cornicens?|cornicines|legion(ary)? (trumpeter|horn-?blower)s?/, 'legion-officer', 'steel', { armour: 'mail', helm: 'legion-helm', weapon: 'war-horn', cloak: 'none' }, LEGION_MAIL],
    [/decan(us|i{1,2})|optio(nes|s)?/, 'legion-officer', 'steel', { armour: 'segmented', helm: 'legion-helm', crest: 'brush', weapon: 'gladius', shield: 'scutum', cloak: 'short' }, LEGION_RED],
    [/triari(i|us)/, 'legion-officer', 'steel', { armour: 'mail', helm: 'legion-helm', crest: 'brush', weapon: 'spear', shield: 'scutum', cloak: 'none' }, LEGION_MAIL],
    [/rorarii|rorarius|velites?/, 'legion-officer', 'steel', { armour: 'clothes', helm: 'cap', weapon: 'javelin', shield: 'round', shieldFace: 'winged', cloak: 'none' }, LEGION_RED],
    [/auxiliar(y|ies)|auxilia/, 'legion-officer', 'steel', { armour: 'mail', helm: 'legion-helm', weapon: 'spatha', shield: 'oval', shieldFace: 'winged', cloak: 'none' }, LEGION_MAIL],
    [/legionar(y|ies)|legionnaires?|hastat(i|us)|principes|princeps|(lamellar|republic|legion)(ian|'s)? (soldier|guard|guardsman|guardsmen|infantry|infantryman|trooper|recruit)s?/, 'legionary', 'steel', { armour: 'segmented', helm: 'legion-helm', weapon: 'gladius', shield: 'scutum', cloak: 'none' }, LEGION_RED],
    [/senators?|consuls?/, 'senator', 'steel', { armour: 'toga', weapon: 'none', cloak: 'none' }, { armour: '#e8e0d0', trim: '#6a2a5a', shirt: '#f0eadc' }],
    [/(standard|banner|flag|colou?r)-?bearers?/, 'bearer', 'steel', { armour: 'mail', helm: 'open', weapon: 'banner', cloak: 'none' }],
    [/knights?|paladins?|champions?|warlords?|captains?|commanders?|marshals?/, 'knight', 'steel', { armour: 'plate', helm: 'visor-up', weapon: 'longsword', shield: 'heater', shieldFace: 'halved', crest: 'plume', pauldrons: 'layered', cloak: 'plain', build: 'built' }],
    [/guards?|guardsm[ae]n|(town |city )?watch|soldiers?|militia(m[ae]n)?|sentr(y|ies)|wardens?|spearm[ae]n|pikem[ae]n|men-at-arms|man-at-arms|sergeants?|corporals?|troopers?/, 'guard', 'steel', { armour: 'mail', helm: 'cap', weapon: 'spear', shield: 'round', back: 'bedroll', cloak: 'none' }],
    [/archers?|scouts?|rangers?|hunters?|huntsm[ae]n|crossbowm[ae]n|bowm[ae]n|longbowm[ae]n|marksm[ae]n/, 'archer', 'leather', { armour: 'leather', helm: 'hood', weapon: 'bow', cloak: 'plain' }],
    [/bandits?|brigands?|outlaws?|raiders?|highwaym[ae]n|pirates?|smugglers?|wreckers?|reavers?/, 'bandit', 'leather', { armour: 'studded', weapon: 'shortsword', offhand: 'dagger', cloak: 'torn' }],
    [/thugs?|toughs?|bruisers?|enforcers?|ruffians?|heavies|leg-breakers?|bully-boys?/, 'thug', 'leather', { armour: 'padded', weapon: 'club', cloak: 'none', build: 'built' }],
    [/berserkers?|barbarians?/, 'berserker', 'leather', { armour: 'hide', weapon: 'greataxe', shield: 'round', cloak: 'none', build: 'built' }],
    [/gladiators?|veterans?|mercenar(y|ies)|sellswords?|duellists?|duelists?|swordsm[ae]n/, 'veteran', 'steel', { armour: 'brigandine', weapon: 'longsword', shield: 'buckler', pauldrons: 'round', back: 'pack', cloak: 'none', build: 'built' }],
    [/assassins?|spies|spy|cutpurses?|thie(f|ves)|rogues?|pickpockets?|burglars?|footpads?/, 'assassin', 'leather', { armour: 'leather', helm: 'hood', weapon: 'dagger', offhand: 'dagger', cloak: 'plain', build: 'skinny' }],
    [/cultists?|cults?|fanatics?|acolytes?/, 'cultist', 'robes', { armour: 'robe', helm: 'hood', weapon: 'sickle', cloak: 'plain' }, { armour: '#3a1a1e', cloak: '#2a1214' }],
    [/priests?|priestess(es)?|clerics?|monks?|friars?|abbots?|abbess(es)?|nuns?|templars?|sextons?|deacons?|vicars?|chaplains?/, 'priest', 'robes', { armour: 'robe', weapon: 'mace', shield: 'heater', shieldMark: 'sun', cloak: 'none', mark: 'sun' }, { armour: '#d8ccb0', trim: '#c8a84a' }],
    [/mages?|wizards?|sorcerers?|sorceress(es)?|warlocks?|witch(es)?|magus|magi|apprentices?|necromancers?|druids?|hedge-?wizards?|hedge-?witch(es)?|enchanters?|enchantress(es)?|conjurers?|stargazers?|astrologers?|seers?/, 'mage', 'robes', { armour: 'robe', helm: 'hood', weapon: 'staff', cloak: 'plain' }],
    [/golems?|constructs?|guardians?/, 'construct', 'iron', { body: 'construct', weapon: 'warhammer', shield: 'tower', shieldFace: 'steel' }]
  ] as PersonRule[]
).map(([re, ...rest]) => [wholeWords(re), ...rest] as PersonRule)

/** The kinds of kin whose numbered members are a war-band (others are townsfolk, or dressed by their role). */
const KIN_GROUP: [RegExp, string][] = [
  [/hobgoblin/, 'legion'],
  [/half-?orc|\borcs?\b|uruk|bugbear|dragonborn/, 'raider'],
  [/goblin|boggart|\bdrow\b|dark elf/, 'skirmisher']
]
/** Ancestries that raid in heavy kit, and those with a look of their own that no war-gear suits; the rest are skirmishers. */
const RAIDERS = new Set(['kholo', 'lizardfolk', 'minotaur', 'centaur'])
const OWN_LOOK = new Set(['conrasu', 'ghoran', 'leshy', 'sprite', 'poppet', 'azarketi', 'anadi', 'skeleton'])

/** Kin: skin, ears, tusks (their builds are in bodies.ts). First match wins. */
const KIN: [RegExp, Opts, Record<string, string>?][] = [
  [/hobgoblin/, { tusks: false, ears: 'pointed', armour: 'mail', helm: 'open' }, { skin: '#c0643a', hair: '#1a1210', armour: '#5a1a1a' }],
  [/half-?orc|\borcs?\b|uruk/, { tusks: true }, { skin: '#7e8c6c', hair: '#1c1a16' }],
  [/goblin|boggart/, { ears: 'long', hair: 'bald' }, { skin: '#7a8a3a' }],
  [/bugbear/, { ears: 'pointed', hair: 'shoulder' }, { skin: '#a0703a', hair: '#5a3a1e' }],
  [/dragonborn/, { ears: 'round', hair: 'bald' }, { skin: '#8a3a2a' }],
  [/aiuvarin/, { ears: 'pointed' }],
  [/dromaar/, { tusks: true }, { skin: '#9a9a7a' }],
  [/\bdrow\b|dark elf/, { ears: 'pointed', hair: 'long', beard: 'none' }, { skin: '#4a4058', hair: '#e8e4f0' }],
  [/\belf|elven|eladrin/, { ears: 'pointed', beard: 'none' }],
  [/dwar(f|ves|ven)|duergar/, { beard: 'full' }],
  [/halfling|gnome/, {}],
  [/tiefling/, { ears: 'pointed' }, { skin: '#9a3a3a', hair: '#1a1010' }],
  [/genasi/, {}, { skin: '#5a7aa0' }]
]

/** Templates that are plain beasts: someone named after one is still a person. */
const BEASTS = new Set(['animal', 'great-beast', 'sea-beast', 'dinosaur', 'legendary-beast', 'dragon', 'wyvern', 'giant-spider', 'elemental'])
/** A person's job at the end of a name that a role below doesn't cover. */
const PEOPLE_JOB = /\b(riders?|handlers?|keepers?|tamers?|trainers?|callers?|breeders?|slayers?|fishers?|fisherm[ae]n|whalers?|trappers?|shamans?|catchers?|sellers?|walkers?|mongers?|racers?|rustlers?|girls?|boys?|m[ae]n|wom[ae]n|lads?|lass(es)?|wife|wives)$/i
/** Zombies' rags, by number, so a crowd isn't in uniform. */
const RAGS = [undefined, '#4a5a50', '#6a4438', '#46485a']

/** Undead people: drawn as people, coloured like the dead. */
const UNDEAD_PEOPLE: [RegExp, Opts, Record<string, string>][] = (
  [
  [/skeleton/, { ancestry: 'skeleton', armour: 'clothes', hair: 'bald', weapon: 'shortsword', shield: 'round', cloak: 'torn', build: 'skinny' }, { skin: '#e4dcc4', armour: '#6a6052', cloak: '#3a342c' }],
  [/zombie|ghoul|ghast|wight|revenant/, { armour: 'clothes', hair: 'shoulder', weapon: 'none', cloak: 'torn' }, { skin: '#8a9a7a', armour: '#4a4236', hair: '#3a3428', cloak: '#2e2a22' }],
  [/ghost|spectre|specter|wraith|banshee|phantom|shade/, { armour: 'robe', helm: 'hood', weapon: 'none', cloak: 'torn' }, { skin: '#c8e0e8', armour: '#8ab0c0', cloak: '#5a7a8a', hair: '#d8e8f0', glow: '#9ae0ff' }],
  [/vampire/, { armour: 'coat', hair: 'long', weapon: 'none', cloak: 'plain' }, { skin: '#e8e0e0', armour: '#1a1014', cloak: '#5a0a14', hair: '#141010' }]
  ] as [RegExp, Opts, Record<string, string>][]
).map(([re, o, c]) => [wholeWords(new RegExp(`(?:${re.source})s?`)), o, c])

type Look = { template: string; preset?: string; options?: Opts }
const of = (template: string, kind: string, ...presets: string[]): Look[] => (presets.length ? presets : [undefined]).map((preset) => ({ template, ...(preset ? { preset } : {}), options: { kind } }))
const unwinged = (kind: string): Look[] => [{ template: 'devil', options: { kind, wings: false } }]
/** The builder's own shapes, for beasts nothing else suits: furred, scaled, plated, feathered. */
const built = (preset: string, options: Opts): Look => ({ template: 'custom', preset, options })

/**
 * Creature types and the pictures their unnamed members share. Which one a monster gets comes from its name, so
 * the same monster always looks the same and two strange ones seldom look alike.
 */
const FAMILY: Record<string, Look[]> = {
  aberration: [...of('horror', 'one-eye', 'one-eye', 'violet'), ...of('horror', 'tentacle-worm', 'violet', 'grey'), ...of('horror', 'beaked-brain', 'beaked-brain', 'green'), ...of('horror', 'fish-mind', 'violet'), ...of('horror', 'jellyfish', 'black'), built('shadow', { body: 'blob', head: 'eye', eyes: 5, tentacles: 6, legs: 0, pattern: 'spots' })],
  celestial: [
    { template: 'angel', preset: 'deva' },
    { template: 'angel', preset: 'planetar', options: { wings: 2 } },
    { template: 'angel', preset: 'dawn', options: { form: 'herald', armour: false } },
    { template: 'angel', preset: 'dawn', options: { armour: false, weapon: 'none' } },
    { template: 'angel', preset: 'solar', options: { weapon: 'bow' } },
    { template: 'angel', preset: 'seraph', options: { form: 'seraph', weapon: 'none' } }
  ],
  construct: of('construct', 'stone').concat(of('construct', 'iron'), of('construct', 'clay'), of('construct', 'wood')),
  dragon: [{ template: 'dragon', preset: 'copper' }, { template: 'dragon', preset: 'green' }, { template: 'dragon', preset: 'blue' }],
  elemental: [{ template: 'elemental' }],
  fey: [...of('wildfolk', 'dryad'), ...of('wildfolk', 'satyr'), ...of('wildfolk', 'naiad'), ...of('wildfolk', 'hag')],
  fiend: [...of('devil', 'horned', 'infernal', 'ice', 'legion'), ...unwinged('barbed'), ...of('devil', 'bone'), ...unwinged('courtier'), ...of('demon', 'ape'), ...of('demon', 'brute'), ...of('demon', 'glabrezu'), ...of('demon', 'fly')],
  giant: ['hill', 'ogre', 'stone', 'ash', 'desert'].map((preset) => ({ template: 'giant', preset })),
  monstrosity: [
    ...of('magic-beast', 'prowler', 'prowler', 'rust', 'slate', 'dusk', 'pale'),
    ...of('magic-beast', 'plated-prowler', 'plated-prowler', 'rust', 'moss', 'slate'),
    built('sand', { body: 'round', head: 'beast', legs: 4, tail: 'long', horns: 'ram', pattern: 'fur' }),
    built('cave', { body: 'long', head: 'bird', legs: 4, tail: 'fan', pattern: 'feathers' }),
    built('swamp', { body: 'long', head: 'reptile', legs: 6, tail: 'spiked', spikes: true, pattern: 'scales' })
  ],
  ooze: ['ooze', 'grey', 'ochre', 'sewer', 'black'].map((preset) => ({ template: 'ooze', preset, options: { kind: 'ooze' } })),
  plant: [...of('plant-monster', 'blight'), ...of('plant-monster', 'mound'), ...of('plant-monster', 'flytrap'), ...of('plant-monster', 'myconid')],
  undead: [...of('corpse', 'ghoul'), ...of('spirit', 'specter'), ...of('corpse', 'zombie', 'plague'), ...of('spirit', 'wraith')]
}

/** Element words in a strange beast's name colour it. */
const BEAST_ELEMENT: Record<string, string> = { fire: 'rust', ice: 'frost', cave: 'slate', shadow: 'dusk', blood: 'rust', bone: 'pale', sand: 'prowler' }

/** Creature types guessed from a name when the token has none. */
const TYPE_WORDS: [RegExp, string][] = [
  [/\b(elemental|mephit|salamander|wisp)\b/, 'elemental'],
  [/\b(ooze|slime|jelly|pudding|blob)\b/, 'ooze'],
  [/\b(demon|devil|imp|fiend|hellhound|succubus|incubus)\b/, 'fiend'],
  [/\b(golem|construct|automaton|animated|homunculus)\b/, 'construct'],
  [/\b(drake|wyvern|wyrm|dragon)\b/, 'dragon'],
  [/\b(angel|deva|celestial)\b/, 'celestial'],
  [/\b(sprite|pixie|dryad|hag|fey)\b/, 'fey'],
  [/\b(ettin|ogre|(hill|stone|frost|fire|cloud|storm) giant)\b|^giant$/, 'giant'],
  [/\b(blight|shambler|treant|myconid|vine|fungus)\b/, 'plant'],
  [/\b(aberration|aboleth|gibbering)\b/, 'aberration'],
  [/\b(wraith|specter|spectre|ghost|shadow|banshee|wight|ghoul|ghast)\b/, 'undead'],
  [/\b(monster|beast|horror|abomination|chimera|manticore|basilisk|hydra|harpy|griffon|gryphon|spider|scorpion|centipede|crab|wasp|ankheg|worm)s?\b/, 'monstrosity']
]

export const typeFromName = (name: string): string | undefined => TYPE_WORDS.find(([re]) => re.test(name.toLowerCase()))?.[1]

/** Elemental flavours by name. */
const ELEMENT: [RegExp, string][] = [
  [/fire|flame|magma|ember|salamander|azer/, 'fire'],
  [/ice|frost|snow|winter|cold/, 'ice'],
  [/earth|stone|rock|mud|clay|gargoyle/, 'cave'],
  [/water|sea|tide|wave/, 'ice'],
  [/air|wind|storm|smoke|cloud/, 'cave'],
  [/shadow|dark|night|void/, 'shadow'],
  [/blood|flesh/, 'blood'],
  [/bone|grave|crypt/, 'bone'],
  [/sand|desert|dust/, 'sand']
]

/**
 * A person of one of the beast-headed (and other unusual) ancestries: kit by role, else by everyday
 * look, else the ancestry's own; colours from the ancestry's palette by the rank number.
 */
function ancestryRecipe(id: string, words: string, n: number | undefined, name: string, season: string | undefined): BaseRecipe {
  const a = ANCESTRIES[id]
  const role = PEOPLE.find(([re]) => re.test(words))
  const folkWord = FOLK_WORDS.find(([re]) => re.test(words))?.[1]
  const woman = (readLook(words).sex ?? (WOMAN_RE.test(words) ? 'woman' : 'man')) === 'woman'
  let preset = a.preset ?? 'leather'
  let options: Opts
  let colors: Record<string, string> = {}
  if (role) {
    preset = role[2]
    options = { ...role[3] }
    colors = { ...(role[4] ?? {}) }
  } else if (folkWord) {
    const fr = folkRecipe(folkPick(folkWord, undefined, words, name, n, season, readLook(words).sex))
    preset = fr.preset
    options = { ...fr.options }
  } else options = { ...(a.kit ?? { armour: 'clothes', weapon: 'shortsword', cloak: 'plain' }) }
  options = vary(options, n)
  options.ancestry = id
  // a goblin's bald head keeps its green in sight
  const fixed: Opts = { ...(a.build ? { build: a.build } : {}), ...(id === 'goblin' ? { hair: 'bald' } : {}), ...(isAncestryHead(a.head ?? '') || woman ? { beard: 'none' } : {}), ...(a.lower ? { cloak: 'none' } : {}) }
  const group = role ? role[1] : folkWord || OWN_LOOK.has(id) ? undefined : RAIDERS.has(id) ? 'raider' : 'skirmisher'
  // its own build and hair; no beard on a beast's head or a woman; no cloak over a centaur's or an anadi's animal body
  Object.assign(options, fixed)
  colors = { ...colors, ...ancestryPalette(id, n) }
  return { template: 'person', preset, options, colors, group, fixed, baseShape: 'disc', reason: `${id}${role ? ' by role' : folkWord ? ` (${folkWord})` : ''}` }
}

/**
 * What to dress a commoner in: man or woman from the card's words or the name ("Martha", "Goody
 * Pell"); a named one (no number) gets a number from the name, so no two names dress alike.
 */
function folkPick(look: string, race: string | undefined, words: string, name: string, n: number | undefined, season: string | undefined, said?: 'man' | 'woman') {
  const byName = n === undefined ? likelyWoman(name) : undefined
  const sex = said ?? (WOMAN_RE.test(words) || byName === true ? 'woman' : n === undefined ? 'man' : undefined)
  return { look, race, sex, n, seed: n === undefined ? nameSeed(name) : undefined, season }
}

/** A recipe before its group's kit and the description dress it. */
interface BaseRecipe extends AutoRecipe {
  /** The kind of group its numbered members belong to (groupKit.ts). */
  group?: string
  /** What its kin decide, which the kit leaves alone (build, hair, beard). */
  fixed?: Opts
}

/** Dogs that a plainer word may stand for. */
const DOGS = new Set(['dog', 'sheepdog', 'terrier'])

/** An animal in the coat its description gives it, else its own of the herd's. */
function animalRecipe(a: AnimalLook, name: string, look: string | undefined, n: number | undefined, reason: string): BaseRecipe {
  const said = describedAnimal(look)
  const [k, s] = [String(a.options?.kind), String(said?.options?.kind)]
  const own: AnimalLook = said && (k === s || (DOGS.has(k) && DOGS.has(s))) ? { preset: said.preset, options: { ...a.options, ...said.options } } : a
  const r = herdCoat(own, n, own === a ? name : `${name} ${look}`)
  return { template: 'animal', preset: r.preset, options: r.options, baseShape: 'square', reason }
}

/**
 * The automatic recipe for a token. Order: a named monster template, then an animal, then the
 * people rules (humanoids, kin, undead people, constructs), then a builder recipe for the type.
 * Never returns null: an unknown thing gets a type-based (or plain built) creature.
 */
function baseRecipe(t: TokenFacts, said: LookReading): BaseRecipe {
  const name = groupName(t.name)
  const words = `${name} ${t.ancestry ?? ''} ${t.look ?? ''}`.toLowerCase()
  const n = rankNumber(t.name)
  // 0) an ancestry in the name or on the sheet ("Tengu Scout", "Kobold Dragon Mage"): a person of that kind
  const named = ancestryOf(`${name} ${t.ancestry ?? ''}`)
  // the season: words on its card ("wrapped in furs") beat the calendar's
  const season = seasonOfWords(`${t.look ?? ''}`) ?? t.season
  if (named && named !== 'skeleton' && !(t.type === 'vehicle' || t.type === 'boat')) return ancestryRecipe(named, words, n, name, season)
  // No type given: guess one from monster words in the name ("Fire Elemental", "Green Slime"); else it is a person.
  const type = (t.type ?? typeFromName(name) ?? '').toLowerCase()

  // 1) the big monsters by name
  if ((type === 'boat' || type === 'ship') && !BOAT_MATCH.test(name) && !AIRSHIP.test(name)) return { template: 'boat', preset: 'oak', options: { kind: 'rowboat' }, baseShape: 'square', reason: 'boat' }
  if (type === 'vehicle' && !VEHICLE_MATCH.test(name) && !BOAT_MATCH.test(name) && !AIRSHIP.test(name)) return { template: 'vehicle', preset: 'oak', options: { kind: 'wagon' }, baseShape: 'square', reason: 'vehicle' }
  // monsters drawn as a person of an odd shape or colour (a redcap, a sahuagin), wearing what their description says
  const own = namedLook(name)
  if (own?.template === 'person') return { ...own, options: { ...own.options }, baseShape: own.options?.body === 'empty' ? 'square' : 'disc', reason: 'named folk' }
  const m = matchCreature(name)
  // people are often named for beasts ("Shark Hunter", "Griffon Knight"): someone humanoid, or whose last word is a person's job, isn't one
  const person = type === 'humanoid' || /\bcultists?$/i.test(name) || (!t.type && (PEOPLE_JOB.test(name) || [...PEOPLE, ...FOLK_WORDS].some(([re]) => re.test(name.toLowerCase().split(/[\s-]+/).pop() ?? ''))))
  if (m?.template === 'animal' && !person) return animalRecipe(m, name, t.look, n, 'named animal')
  if (m && !(person && BEASTS.has(m.template))) return { template: m.template, preset: m.preset, options: m.options, baseShape: m.template === 'corpse' ? 'disc' : 'square', reason: `named ${m.template}` }

  // 2) animals (beasts, and beast-like monsters by name)
  if (!person && (type === 'beast' || !t.type || type === 'monstrosity' || type === 'fiend')) {
    // "Biscuit", a "scruffy brown dog": its description says what its name doesn't
    const a = suggestAnimal(name, type === 'beast') ?? describedAnimal(t.look)
    if (a) return animalRecipe(a, name, t.look, n, `animal (${String(a.options?.kind)})`)
  }

  // 3) undead people: a bare zombie or ghoul is a corpse in rags; one its description arms or armours is dressed as a person
  const dead = /\b(?:(zombie)|ghoul|ghast)s?\b/.exec(words)
  if (dead && !armedByWords(said)) {
    const kind = dead[1] ? 'zombie' : 'ghoul'
    const preset = /drown|sodden|sea|swamp/.test(words) ? 'drowned' : /frozen|frost|ice|snow/.test(words) ? 'frozen' : /burn|char|ash|ember/.test(words) ? 'burnt' : /plague|pox|rot/.test(words) ? 'plague' : kind
    const cloth = said.colors.armour ?? (n ? RAGS[(n - 1) % RAGS.length] : undefined)
    return { template: 'corpse', preset, options: { kind }, ...(cloth ? { colors: { cloth } } : {}), baseShape: 'disc', reason: 'walking corpse' }
  }
  for (const [re, options, colors] of UNDEAD_PEOPLE)
    if (re.test(words)) return { template: 'person', preset: 'steel', options: vary(options, n), colors, ...(options.ancestry === 'skeleton' ? { group: 'skeleton', fixed: { build: 'skinny', beard: 'none' } } : {}), baseShape: 'disc', reason: 'undead person' }

  // 4) people: humanoids, anything a people rule names, and named NPCs with no type
  // an ancestry the NPC card names ("a tengu fence", "lizardfolk hunter")
  const carded = ancestryOf(words)
  if (carded && carded !== 'skeleton' && (!type || type === 'humanoid' || carded === 'goblin' || carded === 'kholo')) return ancestryRecipe(carded, words, n, name, season)
  const kin = KIN.find(([re]) => re.test(words))
  const role = PEOPLE.find(([re]) => re.test(words))
  // common folk (farmers, townsfolk, merchants...) of the common kin, in everyday clothes
  const folkWord = FOLK_WORDS.find(([re]) => re.test(words))?.[1]
  const folkRace = FOLK_RACE_WORDS.find(([re]) => re.test(words))?.[1]
  const monsterKin = !!kin && !folkRace
  // someone the words arm or armour ("mail, shield, spear") is a fighter, not a townsperson
  const armed = armedByWords(said)
  if (!role && !armed && (folkWord || ((!type || type === 'humanoid') && !monsterKin))) {
    const fr = folkRecipe(folkPick(folkWord ?? 'townsfolk', folkRace, words, name, n, season, said.sex))
    return { ...fr, baseShape: 'disc', reason: folkWord ? `folk (${folkWord})` : 'folk' }
  }
  if (type === 'humanoid' || role || kin || !type) {
    const [, group, preset, ro, rc] = role ?? [/./, KIN_GROUP.find(([re]) => re.test(words))?.[1], 'leather', { armour: 'clothes', weapon: 'shortsword', cloak: 'plain' }]
    const options: Opts = { ...ro, ...(kin?.[1] ?? {}) }
    // a role's armour beats a kin's default armour
    if (role && ro.armour) options.armour = ro.armour
    const colors = { ...varyColors(n), ...(rc ?? {}), ...(kin?.[2] ?? {}) }
    const fixed: Opts = { ...(kin?.[1] ?? {}) }
    // what they wear is the role's or the group's, not the kin's
    delete fixed.armour
    delete fixed.helm
    if (/\b(woman|women|lady|girl|female|wife|mother|daughter|sister|queen|priestess|she|her)\b/.test(words)) fixed.beard = 'none'
    const opts: Opts = { ...vary(options, n, fixed), ...(fixed.beard ? { beard: fixed.beard } : {}) }
    // constructs are monsters: they stand on a square
    const shape = opts.body === 'construct' ? 'square' : 'disc'
    return { template: 'person', preset, options: opts, colors, group, fixed, baseShape: shape, reason: role ? 'person by role' : kin ? 'person by kin' : 'person' }
  }

  // 5) anything else gets one of its family's pictures, picked by its name; an unknown beast is a strange beast
  const kind = FAMILY[type] ? type : 'monstrosity'
  const pool = FAMILY[kind]
  const golem = kind === 'construct' ? golemKind(words) : undefined
  const pick: Look = golem ? { template: 'construct', options: { kind: golem } } : pool[nameSeed(name.toLowerCase()) % pool.length]
  const sg: { preset?: string; options?: Opts } = pool.length === 1 ? (CREATURES[pick.template].suggest?.(name) ?? {}) : {}
  const el = ELEMENT.find(([re]) => re.test(words))?.[1]
  const coat = el && pick.template === 'custom' ? el : el && pick.template === 'magic-beast' ? BEAST_ELEMENT[el] : undefined
  return { template: pick.template, preset: coat ?? sg.preset ?? pick.preset, options: { ...(pick.options ?? {}), ...(sg.options ?? {}) }, baseShape: pick.template === 'corpse' ? 'disc' : 'square', reason: `${type || 'unknown'} (${pick.template})` }
}

const OFFHANDS = new Set<string>(OFFHAND)
const ONE = new Set<string>(ONE_HANDED)
const DRAWN = new Set<string>(PEOPLE_WEAPONS)

/**
 * The automatic recipe for a token: picked by the rules below, then dressed by what its description
 * (and NPC card) plainly says: weapons, armour or clothes, head, hair, beard, build, colours. When the
 * words name no weapon, the attacks on its sheet say what it carries. The words always win over a
 * guess from the name.
 */
export function autoRecipe(t: TokenFacts): AutoRecipe {
  const said = readLook(t.look)
  const { group, fixed, ...r } = baseRecipe(t, said)
  const n = rankNumber(t.name)
  if (r.template !== 'person' || r.options?.body === 'construct') return r
  // a suit of armour with nobody in it takes only its arms and colours from what is said of it
  if (r.options?.body === 'empty') {
    const hold = said.options.weapon ?? (t.attacks?.length ? (heldFromAttacks(t.attacks).find((w) => DRAWN.has(w)) ?? 'none') : undefined)
    const { shield, helm } = said.options
    return { ...r, options: { ...r.options, ...(hold ? { weapon: hold } : {}), ...(shield ? { shield } : {}), ...(helm ? { helm } : {}) }, colors: { ...r.colors, ...(said.colors.armour ? { armour: said.colors.armour } : {}) } }
  }
  const o: Opts = { ...(r.options ?? {}) }
  const colors: Record<string, string> = { ...(r.colors ?? {}) }
  const headed = !!o.ancestry && o.ancestry !== 'none'
  const changed: string[] = []
  // the nth of a group: its own weapon, armour and headgear
  const kit = groupKit(group, rankNumber(t.name))
  if (kit) {
    Object.assign(o, kit.hands, kit.dress, fixed)
    for (const [k, v] of Object.entries(kit.colors ?? {})) if (k === 'armour' ? !said.options.armour : true) colors[k] = v
    // the description gives them a shield or something for the left hand: the right hand's weapon must leave it free
    if ((said.options.shield || said.options.offhand) && !said.options.weapon && twoHanded(String(o.weapon))) o.weapon = r.options?.weapon ?? 'shortsword'
  }
  // named for a weapon ("Spearman 3"): that weapon, whatever the rest of the group has
  const named = weaponsInName(groupName(t.name))
  if (named && !said.options.weapon) {
    if (!named.includes(String(o.weapon))) Object.assign(o, handsWith(named[(lookOf(rankNumber(t.name)) ?? 0) % named.length], r.options ?? {}, kit))
  } else if (kit && said.options.weapon) Object.assign(o, handsWith(String(said.options.weapon), r.options ?? {}, kit))
  const fromSheet = !said.options.weapon && t.attacks?.length ? heldFromAttacks(t.attacks).filter((w) => DRAWN.has(w)) : []
  if (fromSheet.length) {
    o.weapon = fromSheet[0]
    const left = fromSheet.slice(1).find((w) => OFFHANDS.has(w))
    o.offhand = ONE.has(fromSheet[0]) && left && (!o.shield || o.shield === 'none') ? left : 'none'
    changed.push('its sheet')
  }
  // the very old carry a stick, not the spear and shield of their kin's war-band, unless the words or a role say so
  if (!said.options.weapon && !fromSheet.length && !/by role/.test(r.reason) && /(?<![a-z])(ancient|elderly|aged|doddering|frail)(?![a-z])/.test((t.look ?? '').toLowerCase())) {
    o.weapon = 'walking-stick'
    o.shield = 'none'
    o.offhand = 'none'
  }
  const words = Object.entries(said.options).filter(([k, v]) => k !== 'weapon' && k !== 'offhand' ? true : DRAWN.has(String(v)) || v === 'none')
  if (words.length || Object.keys(said.colors).length) changed.push('its description')
  for (const [k, v] of words) o[k] = v
  // something in both hands leaves no hand for a shield on the arm (it goes on the back) and nothing in the left
  if (said.options.weapon && !ONE.has(String(said.options.weapon)) && !said.options.oneHanded) o.offhand = 'none'
  const name = groupName(t.name)
  const woman = said.sex ? said.sex === 'woman' : o.figure === 'woman' || WOMAN_RE.test(`${name} ${t.look ?? ''}`)
  if (woman) o.figure = 'woman'
  else if (said.sex) o.figure = 'man'
  if (said.sex === 'woman') o.beard = 'none'
  // a build the words don't say: their kin's, their role's, else one of the usual mix
  if (!said.options.build && (!o.build || (!headed && !/^(folk|named)/.test(r.reason)))) {
    const kin = kinBuilds(`${name} ${t.ancestry ?? ''} ${t.look ?? ''}`)
    if (!o.build || kin) o.build = t.party ? (kin?.[0] ?? 'average') : pickBuild(lookOf(n) ?? nameSeed(name), kin, !['priest', 'mage', 'cultist'].includes(group ?? ''))
  }
  // a legion's soldiers: plain words mean its own kit ("sword and shield": gladius and scutum)
  if (group?.startsWith('legion')) {
    const own: Record<string, Record<string, string>> = { weapon: { longsword: 'gladius', shortsword: 'gladius' }, shield: { round: 'scutum' }, helm: { open: String(r.options?.helm) }, armour: { plate: 'segmented', breastplate: 'muscle-cuirass' }, crest: r.options?.crest ? { brush: String(r.options.crest), plume: String(r.options.crest) } : {} }
    for (const [k, m] of Object.entries(own)) if (said.options[k] && m[String(said.options[k])] && !(k === 'shield' && /round shield/i.test(t.look ?? ''))) o[k] = m[String(said.options[k])]
  }
  // a beast-headed ancestry keeps its own fur, feathers or scales
  for (const [k, v] of Object.entries(said.colors)) if (!(headed && (k === 'skin' || k === 'hair'))) colors[k] = v
  return { ...r, options: o, colors, reason: changed.length ? `${r.reason}, dressed by ${changed.join(' and ')}` : r.reason }
}

/** A key that is the same for every token wearing the same automatic recipe (one shared picture). */
export function recipeKey(r: Pick<AutoRecipe, 'template' | 'preset' | 'colors' | 'options'>): string {
  const sort = (o?: Record<string, unknown>): string => JSON.stringify(Object.fromEntries(Object.entries(o ?? {}).sort(([a], [b]) => a.localeCompare(b))))
  return `${r.template}|${r.preset ?? ''}|${sort(r.colors)}|${sort(r.options)}`
}

// ---------------------------------------------------------------- putting sprites on the map's tokens

/** What the table knows about a token (the saved token, not what the player sees). */
export interface TokenFactsIn {
  name: string
  /** The GM's own word for what it bleeds. */
  bleeds?: BleedKind
  owner: 'player' | 'gm'
  side?: 'party' | 'ally' | 'neutral' | 'enemy'
  kind?: string
  keepPicture?: boolean
  description?: string
  /** Wears the look the player chose on its sheet. */
  sheetLook?: boolean
  /** Linked to a companion's sheet. */
  companion?: boolean
  /** Words from its NPC card (kin, clothes) for the people rules. */
  npcLook?: string
  /** The ancestry/heritage/species on its linked sheet. */
  ancestry?: string
  /** Attack names on its linked sheet. */
  attacks?: string[]
  /** The season on the campaign calendar, for what townsfolk wear. */
  season?: string
}

/** Things that never get a sprite: markers and objects the GM puts on the map as tokens. */
const OBJECT_KINDS = /^(object|marker|item|trap|hazard)$/i

function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/** The automatic sprite for one token, as a creature picture (side and badge set). */
export function autoSprite(f: TokenFactsIn, own?: ArtRecipe): CreatureArt {
  const r = autoRecipe({ name: f.name, type: f.kind, ancestry: f.ancestry, season: f.season, attacks: f.attacks, look: [f.description, f.npcLook].filter(Boolean).join(' ') || undefined, party: f.owner === 'player' || f.companion })
  const ownSide = own && own.kind === 'svg' ? (own.side as TokenFactsIn['side']) : undefined
  const side = f.side ?? (f.owner === 'player' || f.companion ? 'party' : ownSide ?? (r.template === 'vehicle' ? 'neutral' : 'enemy'))
  // A named one keeps the symbol the GM gave its old disc, as a badge on its base.
  const badge = own?.kind === 'svg' && own.glyph && rankNumber(f.name) === undefined ? own.glyph : undefined
  return {
    kind: 'creature',
    template: r.template,
    ...(r.preset ? { preset: r.preset } : {}),
    ...(r.colors && Object.keys(r.colors).length ? { colors: r.colors } : {}),
    ...(r.options && Object.keys(r.options).length ? { options: r.options } : {}),
    side,
    baseShape: r.baseShape,
    ...(badge ? { badge } : {})
  }
}

/** A person sprite that doesn't say whose body it has, worn by someone the words call a woman, gets a woman's. */
function figured(own: ArtRecipe, f: TokenFactsIn): ArtRecipe {
  if (own.kind !== 'creature' || own.template !== 'person' || own.options?.figure || (own.options?.beard && own.options.beard !== 'none')) return own
  const words = [f.description, f.npcLook].filter(Boolean).join(' ')
  return words && readLook(words).sex === 'woman' ? { ...own, options: { ...own.options, figure: 'woman' } } : own
}

/**
 * Every token on the map wears a sprite. Kept as they are: spell creations, objects, tokens the player
 * chose a picture for (keepPicture, or a look on the sheet), and creature or pixel sprites the GM
 * made. A sprite the GM made for a name (forNames) goes on every token of that name. Everything
 * else gets the automatic sprite: one shared picture per recipe ("auto-<hash>"), so six bandits
 * cost one picture. Rank-and-file get their number (Bandit 3) shown on the base.
 */
export function applyAutoSprites<T extends { id: string; name: string; art?: string; spell?: unknown; rank?: number }>(
  scene: { tokens: T[] },
  art: Record<string, ArtRecipe>,
  facts: (id: string) => TokenFactsIn | undefined,
  named: (name: string) => { id: string; art: ArtRecipe } | undefined = () => undefined
): void {
  scene.tokens = scene.tokens.map((tk) => {
    const f = facts(tk.id)
    if (f && tk.art && art[tk.art]) art[tk.art] = figured(art[tk.art], f)
    if (!f || tk.spell || f.keepPicture || f.sheetLook || (f.kind && OBJECT_KINDS.test(f.kind))) return tk
    const n = rankNumber(tk.name)
    const withRank = (t: T): T => (n !== undefined && !t.rank ? { ...t, rank: n } : t)
    const own = tk.art ? art[tk.art] : undefined
    if (own && own.kind !== 'svg') return withRank(tk)
    const gm = named(tk.name)
    if (gm && gm.art.kind !== 'svg') {
      art[gm.id] = gm.art
      return withRank({ ...tk, art: gm.id })
    }
    const sprite = autoSprite(f, own)
    const key = `auto-${hash(JSON.stringify(sprite))}`
    art[key] = sprite
    return withRank({ ...tk, art: key })
  })
}

/** Tags every token with what it bleeds, from the picture it wears and its creature type. */
export function applyBleeds<T extends { id: string; art?: string; spell?: unknown; bleeds?: Bleed }>(scene: { tokens: T[] }, art: Record<string, ArtRecipe>, facts: (id: string) => TokenFactsIn | undefined): void {
  scene.tokens = scene.tokens.map((tk) => {
    if (tk.spell) return { ...tk, bleeds: { kind: 'none' } }
    const f = facts(tk.id)
    const a = tk.art ? art[tk.art] : undefined
    const drawn = a?.kind === 'creature' ? resolveCreature(a) : undefined
    return { ...tk, bleeds: bleedOf(drawn && { template: drawn.t.id, options: drawn.o, colors: drawn.c }, { tag: f?.bleeds, type: f?.kind, words: `${f?.name ?? ''} ${f?.ancestry ?? ''}` }) }
  })
}

// ---------------------------------------------------------------- which way they face

/** Which side a token is on, for facing (objects and markers have none). */
export function sideOfFacts(f: TokenFactsIn | undefined): FacingSide | undefined {
  // objects have no side; vehicles face the way they last went
  if (!f || (f.kind && OBJECT_KINDS.test(f.kind)) || f.kind === 'vehicle' || f.kind === 'boat' || VEHICLE_MATCH.test(f.name)) return undefined
  return f.side ?? (f.owner === 'player' || f.companion ? 'party' : 'enemy')
}

type FacingSide = 'party' | 'ally' | 'neutral' | 'enemy'
const FOES: Record<FacingSide, FacingSide[]> = { party: ['enemy'], ally: ['enemy'], enemy: ['party', 'ally'], neutral: ['party'] }

/**
 * A token that has not turned yet (no saved facing) faces the nearest creature of the other side
 * (the party faces the nearest enemy, enemies the nearest of the party); with none on the map it
 * faces the nearest other creature, else south. Moves, attacks and the GM set a facing that sticks.
 */
export function applyFacing<T extends { id: string; cell: string; floor?: number; size: string; facing?: number; spell?: unknown }>(
  scene: { tokens: T[] },
  sideOf: (id: string) => FacingSide | undefined
): void {
  const at = new Map<string, { x: number; y: number }>()
  for (const t of scene.tokens) {
    try {
      const c = parseCell(t.cell)
      const n = sizeSquares(t.size as TokenSize)
      at.set(t.id, { x: c.col + n / 2, y: c.row + n / 2 })
    } catch {
      /* a bad cell: no facing */
    }
  }
  const creatures = scene.tokens.filter((t) => !t.spell && at.has(t.id) && sideOf(t.id))
  scene.tokens = scene.tokens.map((t) => {
    if (t.facing !== undefined || t.spell || !at.has(t.id)) return t
    const side = sideOf(t.id)
    if (!side) return t
    const me = at.get(t.id)!
    const nearest = (pool: T[]): { x: number; y: number } | undefined => {
      let best: { x: number; y: number } | undefined
      let bd = Infinity
      for (const o of pool) {
        if (o.id === t.id || (o.floor ?? 0) !== (t.floor ?? 0)) continue
        const p = at.get(o.id)!
        const d = (p.x - me.x) ** 2 + (p.y - me.y) ** 2
        if (d > 0 && d < bd) {
          bd = d
          best = p
        }
      }
      return best
    }
    const foes = creatures.filter((o) => FOES[side].includes(sideOf(o.id)!))
    const target = nearest(foes) ?? nearest(creatures)
    return { ...t, facing: target ? facingToward(me, target) : 180 }
  })
}

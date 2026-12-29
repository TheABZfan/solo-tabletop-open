/**
 * What comes out of a creature when it is badly struck, and what lies under it when it dies: blood for most, but an
 * insect's is green, a clockwork leaks oil, a stone golem only chips and a ghost has nothing to lose. Every token gets
 * its tag here, from its picture and its creature type; the GM can set another (`bleeds` on the token).
 * The hits (weaponHits.ts, martialFx.ts) and the fallen pictures (creatures/fallen.ts) both draw from it.
 */

import type { Opts } from './creatures/kit'

export const BLEEDS = ['blood', 'old-blood', 'ichor', 'green', 'violet', 'gold', 'sap', 'slime', 'oil', 'metal', 'stone', 'wood', 'bone', 'dust', 'spirit', 'fire', 'water', 'frost', 'none'] as const
export type BleedKind = (typeof BLEEDS)[number]

/** The tag, and its colour where that is the creature's own (a slime's, a golem's stone). */
export interface Bleed {
  kind: BleedKind
  color?: string
}

/**
 * wet: drops that splash and a pool under the dead; bits: chips that fly and lie about; motes: something light that
 * drifts off and leaves nothing on the floor; nothing: only the blow itself shows.
 */
export type BleedForm = 'wet' | 'bits' | 'motes' | 'nothing'

/** How each looks (four shades, the first is the pool's) and what the GM is told it is. */
export const BLEED_LOOKS: Record<BleedKind, { form: BleedForm; shades: [string, string, string, string]; shine: string; says: string }> = {
  blood: { form: 'wet', shades: ['#7a0a0e', '#9a1016', '#b3161c', '#5e0709'], shine: '#d04048', says: 'red blood' },
  'old-blood': { form: 'wet', shades: ['#33120f', '#46201a', '#2a0d0c', '#54301f'], shine: '#7a5a46', says: 'dark, dead blood (undead flesh)' },
  ichor: { form: 'wet', shades: ['#2c0a1c', '#48122e', '#1c0814', '#64183c'], shine: '#c8446c', says: 'near-black ichor (fiends)' },
  green: { form: 'wet', shades: ['#5a6a1c', '#74882a', '#8fa53a', '#46541a'], shine: '#cfe07a', says: 'green ichor (insects, spiders, great worms)' },
  violet: { form: 'wet', shades: ['#4a2a68', '#623a86', '#7c4ea2', '#38204e'], shine: '#b896dc', says: 'violet ichor (aberrations)' },
  gold: { form: 'wet', shades: ['#d8a83a', '#f0cc62', '#ffe9a0', '#b8862a'], shine: '#fffbe6', says: 'shining golden blood (celestials)' },
  sap: { form: 'wet', shades: ['#9a5c18', '#b87628', '#7c4812', '#d49440'], shine: '#f4d08a', says: 'amber sap (plants)' },
  slime: { form: 'wet', shades: ['#6a9a3a', '#7fae4a', '#5a8630', '#94c25e'], shine: '#e4f4c8', says: 'its own slime (oozes)' },
  oil: { form: 'wet', shades: ['#14120f', '#241f19', '#0c0b0a', '#33291c'], shine: '#8a8fa8', says: 'black oil (iron and clockwork constructs)' },
  metal: { form: 'bits', shades: ['#8a9098', '#b0b6bc', '#686e76', '#c8ccd0'], shine: '#ffffff', says: 'scraps of metal (animated weapons and empty armour)' },
  stone: { form: 'bits', shades: ['#8a857a', '#a49e92', '#6c675e', '#bab4a6'], shine: '#e6e2d8', says: 'chips of stone (stone and clay constructs, earth elementals)' },
  wood: { form: 'bits', shades: ['#7a5630', '#96703f', '#5e4022', '#b48a54'], shine: '#e0c08a', says: 'splinters (wooden things)' },
  bone: { form: 'bits', shades: ['#d8ceb4', '#ece4ce', '#b8ac90', '#f6f0e0'], shine: '#ffffff', says: 'chips of bone (skeletons)' },
  dust: { form: 'motes', shades: ['#a89a7c', '#c0b394', '#8c8066', '#d2c7aa'], shine: '#ece4cc', says: 'dust (mummies, straw and cloth things)' },
  spirit: { form: 'motes', shades: ['#9ac8d8', '#c4e6f0', '#78a8bc', '#e8fafe'], shine: '#ffffff', says: 'pale wisps (ghosts)' },
  fire: { form: 'motes', shades: ['#ff7a1a', '#ffb43a', '#e8501a', '#ffe08a'], shine: '#fff6d0', says: 'embers (fire creatures)' },
  water: { form: 'wet', shades: ['#3a86b8', '#5aa8d4', '#2a6a9a', '#8accea'], shine: '#e8f8ff', says: 'water (water elementals)' },
  frost: { form: 'bits', shades: ['#9ad4ee', '#c4eaf8', '#78b8d8', '#e8faff'], shine: '#ffffff', says: 'splinters of ice (ice creatures)' },
  none: { form: 'nothing', shades: ['#000000', '#000000', '#000000', '#000000'], shine: '#000000', says: 'nothing at all' }
}

/** What the picture knows about itself, once its preset and defaults are filled in. */
export interface BleedArt {
  template: string
  options: Opts
  colors: Record<string, string>
}

export interface BleedFacts {
  /** The GM's own word for it. */
  tag?: BleedKind
  /** Creature type ("construct", "undead"...). */
  type?: string
  /** Its name and ancestry. */
  words?: string
}

const of = (kind: BleedKind, color?: string): Bleed => (color ? { kind, color } : { kind })

/** Things without a figure (a door, a barrel, a statue) and made things whose picture doesn't say what they are of. */
function madeOf(words: string): BleedKind | undefined {
  if (/\b(stone|statue|marble|obsidian|granite|clay|homuncul|brick|pillar|altar|rock|boulder|gargoyle|crystal|glass)/.test(words)) return 'stone'
  if (/\b(wood|wooden|door|barrel|crate|chest|cart|wagon|boat|ship|table|broom|tree|totem|trebuchet|ballista|mast)/.test(words)) return 'wood'
  if (/\b(straw|scarecrow|rug|carpet|cloth|doll|puppet|paper|rag)/.test(words)) return 'dust'
  if (/\b(flesh|carrion|corpse|meat)/.test(words)) return 'old-blood'
  if (/\bbone/.test(words)) return 'bone'
  if (/\b(armou?r|sword|blade|weapon|shield|statuette|chain|cage|gate|portcullis|helmed horror)/.test(words)) return 'metal'
  if (/\b(ice|frost|snow)/.test(words)) return 'frost'
  return undefined
}

/** What an elemental or its kin is of; people who only come from there (merfolk, aarakocra, a cultist) are flesh. */
function elementOf(words: string): BleedKind | undefined {
  if (/folk|aarakocra|cultist|genasi/.test(words)) return undefined
  if (/water|sea|wave|tide|marid|ooze|swamp/.test(words)) return 'water'
  if (/\b(ice|frost|snow|winter)/.test(words)) return 'frost'
  if (/earth|stone|rock|mud|dao|xorn|galeb|crystal|magma/.test(words)) return 'stone'
  if (/air|wind|storm|smoke|djinn|dust|steam|invisible/.test(words)) return 'spirit'
  if (/fire|flame|ember|azer|magmin|lava|burn|salamander|efreet/.test(words)) return 'fire'
  return undefined
}

const ANCESTRY: Record<string, BleedKind> = { automaton: 'oil', poppet: 'dust', skeleton: 'bone', conrasu: 'wood', leshy: 'sap', ghoran: 'sap' }
const MADE: Record<string, BleedKind> = { stone: 'stone', clay: 'stone', gargoyle: 'stone', iron: 'oil', cube: 'oil', sphere: 'oil', flesh: 'old-blood', wood: 'wood', broom: 'wood', chest: 'wood', sword: 'metal', scarecrow: 'dust', rug: 'dust' }
const ELEMENT: Record<string, BleedKind> = { fire: 'fire', water: 'water', air: 'spirit', earth: 'stone' }
const TEMPLATE: Record<string, BleedKind> = {
  'giant-spider': 'green', insect: 'green', 'great-worm': 'green', 'frost-burrower': 'green',
  horror: 'violet', 'eye-tyrant': 'violet', 'tentacled-psion': 'violet', 'tentacle-horror': 'violet',
  treant: 'sap', 'plant-monster': 'sap',
  demon: 'ichor', devil: 'ichor', imp: 'ichor', balor: 'ichor', 'mercenary-fiend': 'ichor',
  angel: 'gold', couatl: 'gold', 'winged-lion': 'gold',
  corpse: 'old-blood', mummy: 'dust', lich: 'bone', 'death-knight': 'bone', flameskull: 'bone', spirit: 'spirit', wisp: 'spirit',
  salamander: 'fire', vehicle: 'wood', boat: 'wood'
}

/** What the picture alone says; undefined when it could be a creature of flesh of any kind (a person, a wolf). */
function byPicture(a: BleedArt): Bleed | undefined {
  const kind = String(a.options.kind ?? '')
  const c = a.colors
  if (a.template === 'person') {
    if (a.options.body === 'empty') return of('metal')
    if (a.options.body === 'construct') return of('oil')
    const k = ANCESTRY[String(a.options.ancestry ?? '')]
    return k && of(k)
  }
  if (a.template === 'animal') return kind === 'beetle' ? of('green') : undefined
  if (a.template === 'construct') {
    const k = a.options.preset === 'bone' ? 'bone' : a.options.preset === 'frost' ? 'frost' : (MADE[kind] ?? 'stone')
    return of(k, k === 'stone' || k === 'wood' ? c.body : undefined)
  }
  if (a.template === 'artifice') return kind === 'flame-spirit' ? of('fire') : kind === 'spirit' ? of('spirit') : of('oil')
  if (a.template === 'ooze') return kind === 'mouths' ? of('violet') : of('slime', c.slime)
  if (a.template === 'gelatinous-cube') return of('slime', c.jelly)
  if (a.template === 'elemental') return of(ELEMENT[kind] ?? 'fire', kind === 'fire' ? undefined : c.main)
  if (a.template === 'genie') return kind === 'efreeti' ? of('fire') : undefined
  if (a.template === 'xorn') return of('stone', c.hide)
  if (a.template === 'naga') return kind === 'bone' ? of('bone') : undefined
  if (a.template === 'magic-beast') return kind === 'firebird' ? of('fire') : undefined
  if (a.template === 'oddity') return ['scorpion-folk', 'hammer-snail', 'snail'].includes(kind) ? of('green') : kind === 'sky-beast' ? of('gold') : undefined
  if (a.template === 'sea-beast') return ['crab', 'scorpion'].includes(kind) ? of('green') : undefined
  if (a.template === 'swarm') return ['insects', 'wasps', 'spiders', 'crabs'].includes(kind) ? of('green') : kind === 'hands' ? of('old-blood') : undefined
  if (a.template === 'imp') return kind === 'mephit' ? of(elementOf(String(a.options.preset ?? '')) ?? 'fire') : of('ichor')
  // a dragon or a giant of bones
  if (a.options.preset === 'bone' && ['dragon', 'giant', 'dinosaur', 'giant-spider', 'eye-tyrant'].includes(a.template)) return of('bone')
  const k = TEMPLATE[a.template]
  return k && of(k)
}

/** What the creature type says; undefined for flesh and blood. */
function byType(type: string, words: string): BleedKind | undefined {
  if (/construct|clockwork/.test(type)) return madeOf(words) ?? 'oil'
  if (/undead/.test(type)) return /ghost|wraith|spect(er|re)|banshee|phantom|shade|shadow|poltergeist|spirit/.test(words) ? 'spirit' : /skelet|\bbone|lich|skull/.test(words) ? 'bone' : /mummy/.test(words) ? 'dust' : /vampire|dhampir/.test(words) ? 'blood' : 'old-blood'
  if (/fiend|demon|devil/.test(type)) return 'ichor'
  if (/celestial/.test(type)) return 'gold'
  if (/aberration/.test(type)) return /\bgith|grimlock/.test(words) ? undefined : 'violet'
  if (/elemental/.test(type)) return elementOf(words)
  if (/ooze/.test(type)) return 'slime'
  if (/plant|fungus/.test(type)) return 'sap'
  if (/spirit/.test(type)) return 'spirit'
  if (/vehicle|boat|ship/.test(type)) return 'wood'
  if (/^(object|marker|item|trap|hazard)$/.test(type)) return madeOf(words) ?? 'none'
  return undefined
}

/** Whether the picture may speak for a creature of this type: some only borrow another creature's shape. */
function trusts(pic: BleedKind, type: string, template: string): boolean {
  if (/humanoid/.test(type)) return template === 'person' || template === 'corpse'
  if (/beast|animal/.test(type) && pic === 'violet') return false
  // something built in the shape of a beast is still a machine
  if (/construct/.test(type)) return !['gold', 'ichor', 'green', 'violet'].includes(pic)
  // a fallen angel is a fiend
  if (/fiend|demon|devil/.test(type)) return !['gold', 'green', 'violet'].includes(pic)
  // a dead treant or spider that walks has no fresh blood in it
  if (/undead/.test(type)) return pic === 'old-blood' || BLEED_LOOKS[pic].form !== 'wet'
  return true
}

/**
 * What this creature bleeds. The GM's word first; then its picture, when that shows what it is made of; then its
 * creature type; else red blood.
 */
export function bleedOf(art: BleedArt | undefined, facts: BleedFacts = {}): Bleed {
  const type = (facts.type ?? '').trim().toLowerCase()
  const words = (facts.words ?? '').toLowerCase()
  const pic = art && byPicture(art)
  if (facts.tag) return pic?.kind === facts.tag ? pic : of(facts.tag)
  const kind = type ? byType(type, words) : undefined
  if (pic && !trusts(pic.kind, type, art!.template)) return of(kind ?? 'blood')
  if (pic) return pic
  if (kind) return of(kind)
  if (/\bautomaton/.test(words)) return of('oil')
  return of('blood')
}

/** The four shades to draw with: the kind's own, or the creature's colour lighter and darker. */
export function bleedShades(b: Bleed): [string, string, string, string] {
  if (!b.color || !/^#[0-9a-f]{6}$/i.test(b.color)) return BLEED_LOOKS[b.kind].shades
  const at = (k: number): string =>
    '#' + [1, 3, 5].map((i) => { const v = parseInt(b.color!.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0') }).join('')
  return [b.color, at(0.2), at(-0.22), at(0.38)]
}

/** For the GM: every tag and what it is. */
export const describeBleeds = (): string => BLEEDS.map((b) => `${b}: ${BLEED_LOOKS[b].says}`).join('; ')

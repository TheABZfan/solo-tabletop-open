import { z } from 'zod'
import { damageType } from './defences'
import type { DieKind } from './polyhedra'

/**
 * What dice look and sound like. Pure data: the 3D view (diceMesh.ts) draws a look, dieLookFor() decides which look a die
 * gets. Nothing here can change a roll: the physics never sees it.
 */

export const DICE_MATERIALS = {
  plastic: 'Plastic',
  resin: 'Clear resin',
  glass: 'Glass',
  gem: 'Gemstone',
  metal: 'Metal',
  worn: 'Worn metal',
  wood: 'Wood',
  stone: 'Stone',
  bone: 'Bone',
  pearl: 'Pearl'
} as const
export type DiceMaterial = keyof typeof DICE_MATERIALS

/** The order is the number the shader knows a pattern by: add new ones at the end. */
export const DICE_PATTERNS = {
  plain: 'Plain',
  layers: 'Layers',
  marble: 'Marble',
  clouds: 'Swirl',
  speckle: 'Speckle',
  glitter: 'Glitter',
  stars: 'Night sky',
  cracks: 'Cracks',
  scales: 'Scales',
  stripes: 'Stripes',
  honeycomb: 'Honeycomb',
  grain: 'Wood grain',
  flames: 'Flames',
  frost: 'Frost',
  lightning: 'Lightning',
  damascus: 'Folded steel',
  drip: 'Drips',
  rays: 'Sunburst',
  waves: 'Waves',
  check: 'Chequers',
  picture: 'Your own'
} as const
export type DicePattern = keyof typeof DICE_PATTERNS
export const PATTERN_IDS = Object.keys(DICE_PATTERNS) as DicePattern[]
/** Patterns that move while the dice lie there. */
export const MOVING: DicePattern[] = ['flames', 'lightning', 'cracks', 'stars', 'waves']

export const DICE_SOUNDS = { plastic: 'Plastic', metal: 'Metal', wood: 'Wood', glass: 'Glass', stone: 'Stone', bone: 'Bone', silent: 'Silent' } as const
export type DiceSound = keyof typeof DICE_SOUNDS
export const SOUND_OF: Record<DiceMaterial, DiceSound> = {
  plastic: 'plastic', resin: 'plastic', glass: 'glass', gem: 'glass', metal: 'metal', worn: 'metal', wood: 'wood', stone: 'stone', bone: 'bone', pearl: 'plastic'
}

export const soundOf = (l: Pick<DiceLook, 'material' | 'sound'>): DiceSound => l.sound ?? SOUND_OF[l.material]

export const DICE_LETTERS = {
  cinzel: ['Carved', '"Cinzel", serif', 700],
  fell: ['Old print', '"IM Fell English", serif', 400],
  cormorant: ['Elegant', '"Cormorant SC", serif', 700],
  sans: ['Clear', '"Source Sans 3", sans-serif', 700]
} as const
export type DiceLetters = keyof typeof DICE_LETTERS

export const DICE_NUMERALS = { digits: '1, 2, 3', roman: 'I, II, III', pips: 'Dots on the d6' } as const
export type DiceNumerals = keyof typeof DICE_NUMERALS

export const DICE_BORDERS = { none: 'None', line: 'Line', double: 'Double line', studs: 'Studs', corners: 'Corner leaves' } as const
export type DiceBorder = keyof typeof DICE_BORDERS

/** A ball of liquid inside a clear die. The look's colours are then the shell, the liquid, and its flakes and swirls. */
export interface LiquidCore {
  /** The liquid's darker colour, in its depths. */
  deep: string
  /** All from 0 to 1. Of the room in the die, and of the ball. */
  size: number
  fill: number
  /** Water to syrup: how long it goes on moving. */
  thick: number
  /** How milky the liquid is, and how clear the shell. */
  cloud: number
  clear: number
  swirl: number
  flakes: number
  bubbles: number
}

export interface DiceLook {
  material: DiceMaterial
  pattern: DicePattern
  /** Three colours of the die itself: the body, the pattern, and the pattern's accent and border. */
  body: string
  second: string
  accent: string
  ink: string
  /** The thin edge round each number, which keeps it readable on a busy die. '' is none. */
  outline: string
  letters: DiceLetters
  numerals: DiceNumerals
  border: DiceBorder
  /** 0.4 (big shapes) to 3 (fine). */
  scale: number
  /** 0 to 1: how much of the pattern shows. */
  strength: number
  /** 0 to 1: light from the numbers, and from the pattern. */
  inkGlow: number
  glow: number
  moves: boolean
  /** Takes the place of the material and the pattern. */
  core?: LiquidCore
  /** Not set: what the material sounds like. */
  sound?: DiceSound
  /** A picture of their own: a data URL here, a file in the app. */
  picture?: string
  /** Where the picture goes: all over, once on each side, or in place of the highest number. */
  pictureOn?: 'tiled' | 'sides' | 'top'
}

const USUAL: DiceLook = {
  material: 'plastic', pattern: 'plain', body: '#c9a227', second: '#e8cf74', accent: '#fff2c0', ink: '#1a1405', outline: '', letters: 'cinzel',
  numerals: 'digits', border: 'none', scale: 1, strength: 1, inkGlow: 0, glow: 0, moves: true
}

const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

/** Can the numbers be read on this die? An edge round them counts. */
export function readable(l: DiceLook): boolean {
  const against = l.outline ? [l.outline] : l.core ? [l.second, l.core.deep] : l.pattern === 'plain' || l.strength < 0.3 ? [l.body] : [l.body, l.second]
  return against.every((c) => contrast(l.ink, c) >= 2.6)
}
/** Black or white, whichever shows best. */
export const outlineFor = (ink: string): string => (lum(ink) > 0.2 ? '#120c08' : '#fff8e6')

export const diceLook = (material: DiceMaterial, pattern: DicePattern, colours: string, more: Partial<DiceLook> = {}): DiceLook => {
  const [body, second, accent, ink, outline = ''] = colours.split(' ')
  const look = { ...USUAL, material, pattern, body, second, accent, ink, outline, ...more }
  return readable(look) ? look : { ...look, outline: outlineFor(ink) }
}
const L = diceLook

const blend = (a: string, b: string, k: number): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`
export const darker = (c: string): string => blend(c, '#000000', 0.65)
const core = (deep: string, more: Partial<LiquidCore> = {}): { core: LiquidCore } => ({ core: { deep, size: 0.94, fill: 1, thick: 0.4, cloud: 0.5, clear: 0.8, swirl: 0.6, flakes: 0.3, bubbles: 0, ...more } })
const LIQUIDS: { id: string; name: string; look: DiceLook }[] = [
  { id: 'healing', name: 'Healing draught', look: L('resin', 'plain', '#ffd9d9 #e81c38 #ffc46b #fff3d6 #4a0510', core('#6d0214', { fill: 0.78, bubbles: 0.5, swirl: 0.35, thick: 0.25 })) },
  { id: 'moonwell', name: 'Moonwell', look: L('resin', 'plain', '#d6e6ff #2f7df0 #dff2ff #ffffff #06163e', core('#081f73', { swirl: 0.8, flakes: 0.35 })) },
  { id: 'kettle', name: 'Hag’s kettle', look: L('resin', 'plain', '#e2f5d0 #7ed321 #c05cf0 #fbffe0 #14240a', core('#1d4a12', { fill: 0.7, bubbles: 0.9, swirl: 0.55, flakes: 0.1, cloud: 0.7, thick: 0.6 })) },
  { id: 'starfall', name: 'Starfall', look: L('resin', 'plain', '#d9d2ff #7a2fc4 #ffe9c2 #fff1c4 #0b0524', core('#0a0630', { swirl: 0.3, flakes: 0.95, cloud: 0.6 })) },
  { id: 'wyrm', name: 'Wyrm’s blood', look: L('resin', 'plain', '#ffcfc0 #8f0c10 #ff9a2e #ffe2a8 #1c0202', core('#1f0204', { swirl: 1, flakes: 0.15, thick: 0.8, cloud: 0.85 })) },
  { id: 'spring', name: 'Blessed spring', look: L('resin', 'plain', '#ffffff #cfeaf5 #ffd257 #7a4a00 #fffdf0', core('#8fc3dc', { fill: 0.82, cloud: 0.12, swirl: 0.3, flakes: 0.6, bubbles: 0.25, thick: 0.15 })) },
  { id: 'blacktide', name: 'Black tide', look: L('resin', 'plain', '#cfd6dc #1c2430 #b9d2dc #ffffff #05070a', core('#040508', { swirl: 0.95, flakes: 0.1, thick: 0.65, cloud: 0.95 })) },
  { id: 'greenhour', name: 'The green hour', look: L('resin', 'plain', '#efffd9 #b8f03c #f6ffd0 #10300a #f4ffdc', core('#3f9a1e', { fill: 0.62, cloud: 0.25, swirl: 0.45, flakes: 0, thick: 0.2 })) },
  { id: 'quicksilver', name: 'Quicksilver', look: L('resin', 'plain', '#eef2f6 #aab4be #ffffff #ffffff #15191e', core('#39424c', { fill: 0.55, cloud: 1, swirl: 0.9, flakes: 0, thick: 0.1 })) },
  { id: 'sunset', name: 'Two suns', look: L('resin', 'plain', '#ffe8dc #ff7a2a #ffd84a #fff6e0 #3c0a30', core('#b01470', { swirl: 0.7, flakes: 0.4, thick: 0.5, cloud: 0.6 })) }
]

export const DICE_PRESETS: { id: string; name: string; group: string; look: DiceLook }[] = [
  { id: 'brass', group: 'Classic', name: 'Brass and ink', look: L('plastic', 'plain', '#c9a227 #e8cf74 #fff2c0 #1a1405') },
  { id: 'ivory', group: 'Classic', name: 'Old ivory', look: L('bone', 'clouds', '#e9dcbc #cdb487 #8a6a3c #4a1a12', { strength: 0.5, letters: 'fell' }) },
  { id: 'ink', group: 'Classic', name: 'Midnight', look: L('plastic', 'speckle', '#161a2c #7d8fc4 #ffffff #f2e6c4', { strength: 0.8 }) },
  { id: 'oxblood', group: 'Classic', name: 'Oxblood', look: L('plastic', 'clouds', '#6d1220 #a72a38 #e7a08d #f6e9d0', { strength: 0.8 }) },
  { id: 'harlequin', group: 'Classic', name: 'Harlequin', look: L('plastic', 'check', '#f0e7d2 #a3202f #1b1b22 #17141a #f0e7d2', { scale: 0.8, letters: 'fell' }) },
  { id: 'steel', group: 'Forged', name: 'Folded steel', look: L('metal', 'damascus', '#8d949c #3f464e #d9dee3 #f4f1e6 #101317', { border: 'line' }) },
  { id: 'gold', group: 'Forged', name: 'King’s gold', look: L('metal', 'plain', '#d9a531 #a87414 #fbe39a #1c0a02 #f3cf6a', { border: 'corners' }) },
  { id: 'copper', group: 'Forged', name: 'Harbour copper', look: L('worn', 'clouds', '#b5643a #3f9d88 #e0a27c #fff0d8 #2a1409', { scale: 1.3 }) },
  { id: 'iron', group: 'Forged', name: 'Black iron', look: L('worn', 'speckle', '#2c2d31 #54443a #8d5a32 #e4b765', { border: 'studs', scale: 0.8 }) },
  { id: 'oak', group: 'Carved', name: 'Oak', look: L('wood', 'grain', '#a8743f #6d4320 #3e2410 #1f0f04') },
  { id: 'ebony', group: 'Carved', name: 'Ebony and silver', look: L('wood', 'grain', '#2b2019 #15100c #c8ccd2 #dfe4ea', { border: 'line' }) },
  { id: 'granite', group: 'Carved', name: 'Granite', look: L('stone', 'speckle', '#7d7c7a #3c3c3e #d8d5cf #121214 #b9b6b0', { scale: 1.7 }) },
  { id: 'marble', group: 'Carved', name: 'White marble', look: L('stone', 'marble', '#ecebe7 #8b8f99 #c2a052 #7a5a14', { border: 'line' }) },
  { id: 'scrimshaw', group: 'Carved', name: 'Scrimshaw', look: L('bone', 'waves', '#efe4ca #2b4a63 #7b93a1 #16283a', { strength: 0.55, letters: 'fell', moves: false }) },
  { id: 'ruby', group: 'Jewels', name: 'Ruby', look: L('gem', 'clouds', '#b00d2b #ff4a5e #ffd0d0 #ffe9b8 #50000f') },
  { id: 'emerald', group: 'Jewels', name: 'Emerald', look: L('gem', 'cracks', '#0a7a4a #5fe0a0 #d8ffe8 #fff3c8 #00301c', { strength: 0.4, scale: 0.7, moves: false }) },
  { id: 'seaglass', group: 'Jewels', name: 'Sea glass', look: L('glass', 'plain', '#7fd0c4 #d9fff6 #ffffff #0d3a3c') },
  { id: 'pearl', group: 'Jewels', name: 'Pearl', look: L('pearl', 'clouds', '#f3eef0 #d9cfe6 #c9e4e6 #5b4470', { strength: 0.6, letters: 'cormorant' }) },
  { id: 'galaxy', group: 'Wondrous', name: 'Night sky', look: L('resin', 'stars', '#150f3c #7b3fb0 #ffffff #fbe7a8 #0d0828', { glow: 0.5 }) },
  { id: 'dragon', group: 'Wondrous', name: 'Dragon scale', look: L('metal', 'scales', '#7c1410 #d8571f #ffc65a #ffe9b0 #2c0402') },
  { id: 'embers', group: 'Wondrous', name: 'Ember heart', look: L('stone', 'cracks', '#1d1614 #ff5a12 #ffc04a #ffd98a #3a0c00', { glow: 0.9, inkGlow: 0.5 }) },
  { id: 'fey', group: 'Wondrous', name: 'Fey glade', look: L('resin', 'glitter', '#2f9a6a #c06adf #fff0a0 #fffbe4 #0f3b2a', { letters: 'cormorant' }) },
  { id: 'storm', group: 'Wondrous', name: 'Storm glass', look: L('resin', 'lightning', '#1b2c5c #8fd0ff #ffffff #ffffff #0b1230', { glow: 0.9 }) },
  { id: 'honey', group: 'Wondrous', name: 'Honeycomb', look: L('resin', 'honeycomb', '#e29a1c #7a3d06 #ffe08a #3b1a00 #ffd67a') },
  ...LIQUIDS.map((p) => ({ ...p, group: 'Liquid' }))
]
export const preset = (id: string): DiceLook => DICE_PRESETS.find((p) => p.id === id)!.look

/** Any look with a liquid of its colour in a clear shell; its pattern waits until the liquid is taken out. */
export const pour = (l: DiceLook): DiceLook => (l.core ? l : { ...l, material: 'resin', sound: undefined, body: blend(l.body, '#ffffff', 0.8), second: l.body, ...core(darker(l.body)), outline: l.outline || outlineFor(l.ink) })
export const drain = (l: DiceLook): DiceLook => (l.core ? { ...l, core: undefined, body: l.second, second: l.core.deep } : l)
/** How much a die sloshes, 0 to 1: thin liquid with room to move is heard best. */
export const wetness = (l: DiceLook): number => (l.core && soundOf(l) !== 'silent' ? (1 - l.core.thick * 0.6) * (l.core.fill > 0.95 ? 0.5 : 1) : 0)

/** Dice for each kind of damage, both games' words. "Weapon" is bludgeoning, piercing and slashing alike. */
export const DAMAGE_LOOKS: Record<string, { name: string; look: DiceLook }> = {
  fire: { name: 'Fire', look: L('resin', 'flames', '#7a1205 #ff6a10 #ffd84a #fff4d0 #4a0800', { glow: 0.9, inkGlow: 0.25 }) },
  cold: { name: 'Cold', look: L('glass', 'frost', '#5fb2e0 #e8fbff #ffffff #0b2c4e #d8f4ff', { glow: 0.1 }) },
  lightning: { name: 'Lightning', look: L('resin', 'lightning', '#1c2468 #86c8ff #ffffff #fff7a8 #0c1038', { glow: 1, inkGlow: 0.2 }) },
  thunder: { name: 'Thunder', look: L('stone', 'waves', '#39405a #8c97c0 #dfe4ff #f4f0ff #181c30', { sound: 'stone' }) },
  acid: { name: 'Acid', look: L('resin', 'drip', '#23420c #a8e01a #f0ff8a #f8ffd0 #142c04', { glow: 0.45 }) },
  poison: { name: 'Poison', look: L('glass', 'clouds', '#2d6b2a #7a3a9a #c4f08a #f0ffd8 #12300f') },
  necrotic: { name: 'Necrotic', look: L('bone', 'cracks', '#26222a #5fae6c #b8ffb0 #cfeecb #0c0a0e', { glow: 0.45, inkGlow: 0.2 }) },
  radiant: { name: 'Radiant', look: L('pearl', 'rays', '#fff3cf #ffcf52 #ffffff #6b3c00 #fff8e2', { glow: 0.3 }) },
  psychic: { name: 'Psychic', look: L('pearl', 'clouds', '#8a2f86 #f28ad0 #7fe0f0 #fff0fb #3c0c3e', { scale: 0.8 }) },
  force: { name: 'Force', look: L('glass', 'honeycomb', '#6a4fe0 #c8b8ff #ffffff #ffffff #251460', { glow: 0.35 }) },
  weapon: { name: 'Weapon', look: L('metal', 'damascus', '#a3a9b0 #59616a #e8ecef #fbf7ea #14181c', { strength: 0.7 }) }
}

/** The GM's dice for each kind of creature. */
export const CREATURE_LOOKS: Record<string, { name: string; look: DiceLook }> = {
  humanoid: { name: 'People', look: L('plastic', 'plain', '#7d2330 #a33a48 #d8b26a #f6e9d0') },
  undead: { name: 'Undead', look: L('bone', 'cracks', '#cfc3a4 #5d5340 #7fae78 #17120c #e6dcc0', { strength: 0.65, scale: 0.8, moves: false }) },
  dragon: { name: 'Dragons', look: preset('dragon') },
  fiend: { name: 'Fiends', look: L('stone', 'cracks', '#1a0f10 #d81818 #ff8a4a #ffb07a #000000', { glow: 0.9, inkGlow: 0.4 }) },
  celestial: { name: 'Celestials', look: L('pearl', 'rays', '#f8f2e2 #e0b64c #ffffff #7a5210', { border: 'line', letters: 'cormorant' }) },
  fey: { name: 'Fey', look: preset('fey') },
  beast: { name: 'Beasts', look: L('bone', 'stripes', '#b98a52 #4a2c16 #e8cf9f #1a0c04 #d8b27c', { strength: 0.75 }) },
  monstrosity: { name: 'Monsters', look: L('plastic', 'scales', '#3f4a2c #7d8a4a #c8b46a #f2ecc8 #161c0c') },
  elemental: { name: 'Elementals', look: L('gem', 'waves', '#1c6a86 #6fd6d8 #f0ffff #ffffff #06303f', { glow: 0.2 }) },
  construct: { name: 'Constructs', look: L('worn', 'plain', '#7a6a4c #4c4130 #c9a55a #15100a', { border: 'studs' }) },
  giant: { name: 'Giants', look: preset('granite') },
  aberration: { name: 'Aberrations', look: L('resin', 'marble', '#2a1240 #b04ab8 #7affc8 #d8ffe8 #12061e', { glow: 0.2 }) },
  ooze: { name: 'Oozes', look: L('glass', 'drip', '#4f8a1c #c4ec4a #f0ffb0 #12240a #d8f59a') },
  plant: { name: 'Plants', look: L('wood', 'grain', '#5f7a34 #37491c #a9c064 #f1f4cf #1c280c', { border: 'corners' }) }
}

const colour = /^#[0-9a-f]{6}$/i
const keysOf = <T extends object>(o: T): [keyof T & string] => Object.keys(o) as [keyof T & string]
const hue = (usual: string) => z.string().regex(colour).catch(usual)
const between = (min: number, max: number, usual: number) => z.number().min(min).max(max).catch(usual)

/** A look as it is kept in a file. What is missing or odd falls back to the plain die's. */
export const diceLookSchema = z.object({
  material: z.enum(keysOf(DICE_MATERIALS)).catch(USUAL.material),
  pattern: z.enum(keysOf(DICE_PATTERNS)).catch(USUAL.pattern),
  body: hue(USUAL.body),
  second: hue(USUAL.second),
  accent: hue(USUAL.accent),
  ink: hue(USUAL.ink),
  outline: z.string().regex(/^(#[0-9a-f]{6})?$/i).catch(''),
  letters: z.enum(keysOf(DICE_LETTERS)).catch(USUAL.letters),
  numerals: z.enum(keysOf(DICE_NUMERALS)).catch(USUAL.numerals),
  border: z.enum(keysOf(DICE_BORDERS)).catch(USUAL.border),
  scale: between(0.4, 3, 1),
  strength: between(0, 1, 1),
  inkGlow: between(0, 1.5, 0),
  glow: between(0, 1.5, 0),
  moves: z.boolean().catch(true),
  core: z
    .object({ deep: hue('#101010'), size: between(0.5, 1, 0.94), fill: between(0.2, 1, 1), thick: between(0, 1, 0.4), cloud: between(0, 1, 0.5), clear: between(0, 1, 0.8), swirl: between(0, 1, 0.6), flakes: between(0, 1, 0.3), bubbles: between(0, 1, 0) })
    .optional()
    .catch(undefined),
  sound: z.enum(keysOf(DICE_SOUNDS)).optional().catch(undefined),
  picture: z.string().max(900_000).regex(/^data:image\/(png|webp|jpeg);base64,[\w+/=]+$/).optional().catch(undefined),
  pictureOn: z.enum(['tiled', 'sides', 'top']).optional().catch(undefined)
})

/** A look from text somebody shared, or null when it isn't one. */
export function lookFromText(text: string): DiceLook | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>
    const sure = z.object({ material: z.enum(keysOf(DICE_MATERIALS)), pattern: z.enum(keysOf(DICE_PATTERNS)), body: z.string().regex(colour), ink: z.string().regex(colour) })
    return sure.safeParse(raw).success ? diceLookSchema.parse(raw) : null
  } catch {
    return null
  }
}

const named = z.record(z.string().max(30), diceLookSchema.nullable())
const DIE_SIZES = ['d4', 'd6', 'd8', 'd10', 'd100', 'd12', 'd20'] as const

/**
 * Everybody's dice: the player's, the GM's, and the looks that go with a damage type or a kind of creature. Only what they
 * changed is kept: a damage type or creature that isn't here has its ready-made look, and null follows the usual dice.
 */
export const diceBoxSchema = z.object({
  /** The player's dice (not set: plain ones in the theme's colours). */
  all: diceLookSchema.optional(),
  die: z.partialRecord(z.enum(DIE_SIZES), diceLookSchema).default({}),
  /** The GM's dice (not set: plain red). */
  gm: diceLookSchema.optional(),
  damage: named.default({}),
  /** The attack's own d20 takes the look of its damage too. */
  d20Damage: z.boolean().default(false),
  creature: named.default({})
})
export type DiceBox = z.infer<typeof diceBoxSchema>
export const emptyBox = (): DiceBox => ({ die: {}, damage: {}, d20Damage: false, creature: {} })

export const DICE_TRAYS = { felt: 'Felt', wood: 'Wooden table', stone: 'Stone' } as const
export type DiceTray = keyof typeof DICE_TRAYS

/** The app's dice file (one for every campaign). */
export const diceFileSchema = z.object({
  box: diceBoxSchema,
  /** What they kept under a name, for every campaign: one look, or all their dice at once. */
  saved: z.array(z.object({ id: z.string().max(40), name: z.string().min(1).max(40), look: diceLookSchema.optional(), box: diceBoxSchema.optional() })).max(200).default([]),
  /** Off: nobody's dice change with the damage. */
  damageOn: z.boolean().default(true),
  /** Dice with liquid in them are heard to slosh. */
  slosh: z.boolean().default(true),
  /** What the dice sound like they fall on. */
  tray: z.enum(keysOf(DICE_TRAYS)).catch('wood')
})
export type DiceFile = z.infer<typeof diceFileSchema>
const companionDiceSchema = z.object({ all: diceLookSchema.optional(), die: z.partialRecord(z.enum(DIE_SIZES), diceLookSchema).default({}) })
/** Each companion's own dice, by sheet. A companion that isn't here rolls the ordinary dice. */
export type CompanionDice = Record<string, z.infer<typeof companionDiceSchema>>
/**
 * A campaign's own dice. Off, they are kept for when they want them again. No box: it never had any. The companions belong
 * to the campaign, so their dice count whether it is on or off.
 */
export const campaignDiceSchema = z.object({ on: z.boolean(), box: diceBoxSchema.optional(), companions: z.record(z.string().max(80), companionDiceSchema).optional() })
export type CampaignDice = z.infer<typeof campaignDiceSchema>
export type SavedDice = DiceFile['saved'][number]
export interface DiceView extends DiceFile {
  campaign: CampaignDice
}
export type DiceSave = Partial<DiceFile> & { campaign?: CampaignDice }

export interface DieContext {
  kind: DieKind
  variant?: 'tens'
  /** "fire", for a damage die (or the attack's d20). */
  damage?: string
  /** The sheet of the companion who rolls. */
  companion?: string
  /** "undead", for a creature the player knows to be one. */
  creature?: string
  /** An NPC's own dice. */
  look?: DiceLook
}

const WEAPON = ['slashing', 'piercing', 'bludgeoning', 'physical', 'bleed', 'precision']
const SAME: Record<string, string> = { electricity: 'lightning', sonic: 'thunder', void: 'necrotic', negative: 'necrotic', vitality: 'radiant', positive: 'radiant', spirit: 'radiant', holy: 'radiant', unholy: 'necrotic', mental: 'psychic' }
export const damageKey = (d: string): string => (WEAPON.includes(d) ? 'weapon' : (SAME[d] ?? d))

const chosen = (mine: Record<string, DiceLook | null>, stock: Record<string, { look: DiceLook }>, key: string): DiceLook | undefined => (mine[key] === undefined ? stock[key]?.look : (mine[key] ?? undefined))
export const damageLook = (box: DiceBox, damage: string): DiceLook | undefined => chosen(box.damage, DAMAGE_LOOKS, damageKey(damage))
export const creatureLook = (box: DiceBox, creature: string): DiceLook | undefined => chosen(box.creature, CREATURE_LOOKS, creature)

/** The most particular look wins: the damage, then who rolls (a companion, an NPC's own dice, its kind), then the size of die, then the usual one. */
export function dieLookFor(box: DiceBox, who: 'player' | 'gm', c: DieContext, usual: DiceLook, damageOn = true, companions: CompanionDice = {}): DiceLook {
  const hurt = damageOn && c.damage && (c.kind !== 'd20' || box.d20Damage) ? damageLook(box, c.damage) : undefined
  if (hurt) return hurt
  const theirs = c.companion ? companions[c.companion] : undefined
  const own = theirs && ((c.variant === 'tens' ? theirs.die.d100 : undefined) ?? theirs.die[c.kind] ?? theirs.all)
  if (own) return own
  if (who === 'gm') return c.look ?? (c.creature && c.creature !== 'humanoid' ? creatureLook(box, c.creature) : undefined) ?? box.gm ?? usual
  return (c.variant === 'tens' ? box.die.d100 : undefined) ?? box.die[c.kind] ?? box.all ?? usual
}

/** What hurts in "Torvin: longsword (fire)", "2 fire damage" or plain "fire", or undefined. */
export function damageInWords(reason: string | undefined): string | undefined {
  const s = (reason ?? '').toLowerCase()
  const words = [s, ...[...s.matchAll(/\(([a-z]+)\)|\b([a-z]+) damage\b/g)].map((m) => m[1] ?? m[2])]
  return words.map((w) => damageType(w)).find((w) => w) ?? undefined
}

const ROMAN: [number, string][] = [[90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
export function numeral(n: number, style: DiceNumerals): string {
  if (style !== 'roman' || n === 0) return String(n)
  let out = ''
  for (const [v, s] of ROMAN) while (n >= v) (out += s), (n -= v)
  return out
}

import { z } from 'zod'
import { parseCell, type Cell, type GridSize } from './grid'
import { sizeSquares, footprint, type TokenSize } from './geometry'
import { FEATURE_AURAS } from './featureAuras'

/**
 * Auras and zones: lasting spell areas on the battlemap. An aura either follows a token (Spirit
 * Guardians, a held torch's glow, a paladin's aura) or sits on a square (Moonbeam, Wall of Fire, Darkness). The app draws, moves, times and reports them; it never rolls
 * or applies damage.
 */

export const AURA_LOOKS = ['glow', 'spirits', 'flames', 'frost', 'storm', 'holy', 'shadow', 'mist', 'thorns', 'blades', 'web', 'water', 'arcane', 'poison', 'force', 'wind', 'prism'] as const
export type AuraLook = (typeof AURA_LOOKS)[number]
export const AURA_SHAPES = ['circle', 'square', 'cone', 'line'] as const
export type AuraShape = (typeof AURA_SHAPES)[number]

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like "#ff7a1a".')

/** Colours each look uses unless the GM gives others. */
export const LOOK_COLORS: Record<AuraLook, [string, string]> = {
  glow: ['#ffb54a', '#fff1c9'],
  spirits: ['#9fd8ff', '#f2fbff'],
  flames: ['#ff5a14', '#ffd24a'],
  frost: ['#8fd8ff', '#f0fdff'],
  storm: ['#8fb8ff', '#ffffff'],
  holy: ['#ffe27a', '#fffbe8'],
  shadow: ['#1b1226', '#5b3a8c'],
  mist: ['#b8c2cc', '#eef2f5'],
  thorns: ['#4f7a2a', '#a8d65a'],
  blades: ['#c9d2dc', '#ffffff'],
  web: ['#d8d4c8', '#ffffff'],
  water: ['#2f7fc0', '#bfe8ff'],
  arcane: ['#a46cff', '#f0e2ff'],
  poison: ['#6fae2c', '#d6f59a'],
  force: ['#b8a8ff', '#f4f0ff'],
  wind: ['#cfe0ea', '#ffffff'],
  prism: ['#ffffff', '#ffffff']
}

export const AuraSchema = z.object({
  id: z.string().min(1).max(64),
  /** What it is called on the map and in the log, e.g. "Spirit Guardians". */
  name: z.string().min(1).max(60),
  /** Follows this token (its id). */
  token: z.string().max(80).optional(),
  /** Or sits centred on this square. */
  cell: z.string().max(8).optional(),
  /** The floor that square is on (left out: the ground floor); an aura on a token is on the token's floor. */
  floor: z.number().int().min(-20).max(40).optional(),
  shape: z.enum(AURA_SHAPES).default('circle'),
  /** Feet: circle = radius (from the token's edge when it follows a token), square = side, cone/line = length. */
  size: z.number().min(1).max(1000),
  /** line: width in feet (default 5). */
  width: z.number().min(1).max(200).optional(),
  /** cone/line: which way it points, in degrees (0 = east/right, 90 = south/down). */
  facing: z.number().min(-360).max(720).optional(),
  look: z.enum(AURA_LOOKS).default('glow'),
  color: Color.optional(),
  color2: Color.optional(),
  /** 0.2 (faint) to 1 (strong). Default 0.7. */
  strength: z.number().min(0.2).max(1).optional(),
  /** Who made it (a token id): concentration is checked on this creature's sheet. */
  caster: z.string().max(80).optional(),
  /** Ends when the caster stops concentrating (needs a linked sheet). */
  concentration: z.boolean().optional(),
  /** The spell the caster was concentrating on when it was made. */
  concentrationOn: z.string().max(80).optional(),
  /** Rounds left (counted down at the start of the caster's turn, or each new round without a caster). */
  rounds: z.number().int().min(0).max(100000).optional(),
  /** End it by itself when the rounds run out (otherwise the GM is reminded). */
  autoEnd: z.boolean().optional(),
  /** Only the GM knows it is there. */
  hidden: z.boolean().optional(),
  /** Gives light, in feet (Daylight, a flaming sphere, a held torch). Counts for fog in dark scenes. */
  light: z.object({ bright: z.number().min(0).max(1000), dim: z.number().min(0).max(1000).default(0) }).optional(),
  /** Heavily obscured: the player can't see creatures inside unless one of their own is in it too. */
  obscures: z.boolean().optional(),
  /** Show the name tag on the map (default true). */
  tag: z.boolean().optional(),
  /** GM notes (what it does, damage, save). Never shown to the player. */
  note: z.string().max(400).optional()
})
export type Aura = z.infer<typeof AuraSchema>

/** What the window gets for an aura. Distances in squares; x/y is the centre (squares from A1's corner). */
export interface AuraView {
  id: string
  name: string
  token?: string
  floor?: number
  x: number
  y: number
  shape: AuraShape
  /** circle: radius; square: half the side; cone/line: length. */
  reach: number
  /** line: width. */
  width: number
  /** cone/line: radians. */
  facing: number
  /** cone/line: how far from the centre it starts (the edge of the token). */
  start: number
  look: AuraLook
  color: string
  color2: string
  strength: number
  obscures: boolean
  tag: boolean
  /** Whose it is, when the player can see them. */
  caster?: string
  rounds?: number
  concentration?: boolean
  light?: { bright: number; dim: number }
}

/** Ready-made auras for common lasting spells and features. Any field the GM gives overrides it. */
export const AURA_PRESETS: Record<string, Omit<Partial<Aura>, 'id'> & { name: string; size: number; look: AuraLook }> = {
  'spirit-guardians': { name: 'Spirit Guardians', shape: 'circle', size: 15, look: 'spirits', concentration: true, rounds: 100, note: 'Enemies of your choice: speed halved; Wis save when they enter or end their turn there, 3d8 radiant/necrotic (half on save).' },
  'aura-of-protection': { name: 'Aura of Protection', shape: 'circle', size: 10, look: 'holy', strength: 0.45 },
  torch: { name: 'Torch', shape: 'circle', size: 20, look: 'glow', strength: 0.5, light: { bright: 20, dim: 20 }, tag: false },
  lantern: { name: 'Lantern', shape: 'circle', size: 30, look: 'glow', strength: 0.45, light: { bright: 30, dim: 30 }, tag: false },
  light: { name: 'Light', shape: 'circle', size: 20, look: 'glow', color: '#ffe9a8', strength: 0.45, light: { bright: 20, dim: 20 }, tag: false, rounds: 600 },
  daylight: { name: 'Daylight', shape: 'circle', size: 60, look: 'holy', strength: 0.4, light: { bright: 60, dim: 60 }, rounds: 600 },
  darkness: { name: 'Darkness', shape: 'circle', size: 15, look: 'shadow', obscures: true, concentration: true, rounds: 100 },
  'fog-cloud': { name: 'Fog Cloud', shape: 'circle', size: 20, look: 'mist', obscures: true, concentration: true, rounds: 600 },
  'stinking-cloud': { name: 'Stinking Cloud', shape: 'circle', size: 20, look: 'poison', obscures: true, concentration: true, rounds: 10 },
  'whirling-blades': { name: 'Whirling Blades', shape: 'square', size: 5, look: 'blades', concentration: true, rounds: 10 },
  moonbeam: { name: 'Moonbeam', shape: 'circle', size: 5, look: 'holy', color: '#cfe6ff', color2: '#ffffff', concentration: true, rounds: 10, light: { bright: 0, dim: 5 } },
  'flaming-sphere': { name: 'Flaming Sphere', shape: 'circle', size: 5, look: 'flames', concentration: true, rounds: 10, light: { bright: 20, dim: 20 } },
  'wall-of-fire': { name: 'Wall of Fire', shape: 'line', size: 60, width: 5, look: 'flames', concentration: true, rounds: 10, light: { bright: 10, dim: 10 } },
  web: { name: 'Web', shape: 'square', size: 20, look: 'web', concentration: true, rounds: 600 },
  'spike-growth': { name: 'Spike Growth', shape: 'circle', size: 20, look: 'thorns', concentration: true, rounds: 100 },
  'sleet-storm': { name: 'Sleet Storm', shape: 'circle', size: 40, look: 'frost', obscures: true, concentration: true, rounds: 10 },
  'call-lightning': { name: 'Call Lightning', shape: 'circle', size: 60, look: 'storm', strength: 0.35, concentration: true, rounds: 100 },
  'silence': { name: 'Silence', shape: 'circle', size: 20, look: 'arcane', color: '#7d8aa8', strength: 0.45, concentration: true, rounds: 100 },
  'grease': { name: 'Grease', shape: 'square', size: 10, look: 'water', color: '#5a4a2a', color2: '#a08850', rounds: 10 },
  'black-tentacles': { name: 'Black Tentacles', shape: 'square', size: 20, look: 'shadow', concentration: true, rounds: 10 },
  'ice-storm': { name: 'Ice Storm', shape: 'circle', size: 20, look: 'frost', rounds: 1, note: 'Difficult terrain until the end of the caster\'s next turn.' },
  'wall-of-force': { name: 'Wall of Force', shape: 'line', size: 100, width: 5, look: 'force', concentration: true, rounds: 100, note: 'An invisible wall nothing physical can pass; immune to all damage; Disintegrate destroys it. It does not block sight (the app does not stop tokens).' },
  'delayed-blast-fireball': { name: 'Delayed Blast Fireball', shape: 'circle', size: 5, look: 'glow', color: '#ff7a1a', color2: '#fff0b0', strength: 1, concentration: true, rounds: 10, light: { bright: 20, dim: 20 }, note: 'The bead: +1d6 fire each turn it waits; explodes (20-ft radius) when concentration ends or something touches it.' },
  'aura-of-life': { name: 'Aura of Life', shape: 'circle', size: 30, look: 'holy', color: '#c8f59a', color2: '#fbfff0', concentration: true, rounds: 100, note: 'Allies inside: resistance to necrotic; HP max can\'t be reduced; an ally at 0 HP regains 1 HP at the start of its turn.' },
  'tiny-hut': { name: "Tiny Hut", shape: 'circle', size: 10, look: 'arcane', strength: 0.5, rounds: 4800, note: 'A 10-ft dome; creatures and objects inside when cast pass freely; others are barred. Opaque from outside.' },
  'bless-pf2e': { name: 'Bless', shape: 'circle', size: 15, look: 'holy', color: '#ffe27a', color2: '#fffbe8', strength: 0.35, rounds: 10, note: 'Allies inside: +1 status bonus to attack rolls. Sustain: the radius grows by 10 ft.' },
  'frightful-presence': { name: 'Frightful Presence', shape: 'circle', size: 30, look: 'shadow', color: '#5a1020', color2: '#c0303a', strength: 0.4 },
  // ---- the rules-library spells (spellLibrary.ts) ----
  entangle: { name: 'Entangle', shape: 'square', size: 20, look: 'thorns', color: '#5a9a2a', color2: '#c8f07a', concentration: true, rounds: 10, note: 'Difficult terrain; Str save or Restrained when it appears.' },
  'continual-flame': { name: 'Continual Flame', shape: 'circle', size: 20, look: 'glow', color: '#ff9a3a', color2: '#ffe9a8', strength: 0.4, light: { bright: 20, dim: 20 }, tag: false },
  'pass-without-trace': { name: 'Pass without Trace', shape: 'circle', size: 30, look: 'mist', color: '#5a6a5a', color2: '#b8c8b0', strength: 0.25, concentration: true, rounds: 600, note: '+10 to Stealth checks for the caster\'s allies inside.' },
  'zone-of-truth': { name: 'Zone of Truth', shape: 'circle', size: 15, look: 'holy', color: '#ffe9a8', strength: 0.35, rounds: 100 },
  'conjure-animals': { name: 'Conjure Animals', shape: 'circle', size: 10, look: 'spirits', color: '#7fd06a', color2: '#fff3c0', concentration: true, rounds: 100, note: 'The spectral pack moves with the caster\'s turn; Dex save for creatures it comes near.' },
  'magic-circle': { name: 'Magic Circle', shape: 'circle', size: 10, look: 'arcane', color: '#ffe9a8', color2: '#ffffff', strength: 0.5, rounds: 600 },
  'spirit-ring': { name: 'Spirit Ring', shape: 'circle', size: 10, look: 'spirits', color: '#9fb8ff', color2: '#f0f4ff', concentration: true, rounds: 10 },
  'wind-wall': { name: 'Wind Wall', shape: 'line', size: 50, width: 5, look: 'wind', color: '#cfe6ff', color2: '#ffffff', concentration: true, rounds: 10 },
  'conjure-minor-elementals': { name: 'Conjure Minor Elementals', shape: 'circle', size: 15, look: 'spirits', color: '#ffb36b', color2: '#cfe6ff', concentration: true, rounds: 100 },
  'conjure-woodland-beings': { name: 'Conjure Woodland Beings', shape: 'circle', size: 10, look: 'thorns', color: '#7fd06a', color2: '#ffe8ff', concentration: true, rounds: 100 },
  'guardian-of-faith': { name: 'Guardian of Faith', shape: 'circle', size: 10, look: 'holy', color: '#ffe27a', color2: '#fffbe8', rounds: 4800, light: { bright: 0, dim: 10 }, note: 'The spectral guardian: an enemy that first comes within 10 ft makes a Dex save (20 radiant, half on save); it vanishes after 60 damage.' },
  'ball-of-water': { name: 'Ball of Water', shape: 'circle', size: 5, look: 'water', concentration: true, rounds: 10 },
  'antilife-shell': { name: 'Antilife Shell', shape: 'circle', size: 10, look: 'force', color: '#7ee0a1', color2: '#e8fff0', concentration: true, rounds: 600, note: 'Creatures other than Undead and Constructs can\'t enter or reach through the shell.' },
  cloudkill: { name: 'Cloudkill', shape: 'circle', size: 20, look: 'poison', color: '#8ac83a', color2: '#e5ff8a', obscures: true, concentration: true, rounds: 100, note: 'Moves 10 ft away from the caster at the start of each of the caster\'s turns.' },
  dawn: { name: 'Ring of Sunlight', shape: 'circle', size: 30, look: 'holy', color: '#ffe27a', color2: '#fffbe8', concentration: true, rounds: 10, light: { bright: 30, dim: 30 } },
  hallow: { name: 'Hallow', shape: 'circle', size: 60, look: 'holy', color: '#ffe9a8', color2: '#ffffff', strength: 0.25, tag: true },
  'insect-plague': { name: 'Insect Plague', shape: 'circle', size: 20, look: 'poison', color: '#6a5a2a', color2: '#c8b070', obscures: true, concentration: true, rounds: 100 },
  'wall-of-stone': { name: 'Wall of Stone', shape: 'line', size: 100, width: 5, look: 'force', color: '#8a7a5a', color2: '#e0d0b0', concentration: true, rounds: 100, note: 'Solid stone (ten 10-ft panels); permanent if concentration lasts the full 10 minutes. The app does not stop tokens.' },
  'angry-wilds': { name: 'Angry Wilds', shape: 'square', size: 60, look: 'thorns', color: '#5a9a2a', color2: '#c8f07a', concentration: true, rounds: 10 },
  // ---- cantrips and the 6th to 9th level (greatSpells.ts) ----
  'dancing-lights': { name: 'Dancing Lights', shape: 'circle', size: 10, look: 'glow', color: '#ffe9a8', color2: '#ffffff', strength: 0.5, concentration: true, rounds: 10, light: { bright: 0, dim: 20 }, tag: false },
  'blade-barrier': { name: 'Blade Barrier', shape: 'line', size: 100, width: 5, look: 'blades', concentration: true, rounds: 100, note: 'Dex save (6d10 force, half on save) on entering or ending a turn there; difficult terrain; three-quarters cover behind it.' },
  forbiddance: { name: 'Forbiddance', shape: 'circle', size: 100, look: 'holy', color: '#ffe9a8', color2: '#ffffff', strength: 0.2, rounds: 14400 },
  'globe-of-invulnerability': { name: 'Globe of Invulnerability', shape: 'circle', size: 10, look: 'force', color: '#9fd0ff', color2: '#ffffff', concentration: true, rounds: 10, note: 'Spells of 5th level or lower (one more per slot level above 6th) cast from outside can\'t affect anything inside.' },
  'mantle-of-flame': { name: 'Mantle of Flame', shape: 'circle', size: 5, look: 'flames', strength: 0.55, concentration: true, rounds: 100, light: { bright: 30, dim: 30 } },
  'wall-of-ice': { name: 'Wall of Ice', shape: 'line', size: 100, width: 5, look: 'frost', strength: 1, concentration: true, rounds: 100, note: 'Ten 10-ft panels, each AC 12 and 30 hit points, vulnerable to fire. The app does not stop tokens.' },
  'wall-of-thorns': { name: 'Wall of Thorns', shape: 'line', size: 60, width: 5, look: 'thorns', strength: 1, obscures: true, concentration: true, rounds: 100, note: 'Moving through costs 4 ft for every foot; Dex save (7d8 slashing) on entering or ending a turn there.' },
  'conjure-celestial': { name: 'Conjure Celestial', shape: 'circle', size: 10, look: 'holy', color: '#ffe9a8', color2: '#ffffff', strength: 0.9, concentration: true, rounds: 100, light: { bright: 10, dim: 10 }, note: 'Each creature it reaches: healed 4d12 + modifier, or a Dex save against 6d12 radiant. The caster can move it 30 ft when they move.' },
  forcecage: { name: 'Forcecage', shape: 'square', size: 20, look: 'force', color: '#7fb0ff', color2: '#ffffff', strength: 0.8, concentration: true, rounds: 600, note: 'No way out but teleporting (Cha save first); only Disintegrate destroys it.' },
  'reverse-gravity': { name: 'Reverse Gravity', shape: 'circle', size: 50, look: 'arcane', color: '#b8a8ff', color2: '#f4f0ff', strength: 0.45, concentration: true, rounds: 10 },
  whirlwind: { name: 'Great Wind', shape: 'circle', size: 10, look: 'wind', color: '#9aa6b4', color2: '#ffffff', concentration: true, rounds: 10 },
  'antimagic-field': { name: 'Antimagic Field', shape: 'circle', size: 10, look: 'force', color: '#7a8490', color2: '#dfe6ee', strength: 0.7, concentration: true, rounds: 600, note: 'No spells or magical effects work inside; magic items are ordinary there.' },
  earthquake: { name: 'Earthquake', shape: 'circle', size: 100, look: 'mist', color: '#8a7a5a', color2: '#c8b48a', strength: 0.35, concentration: true, rounds: 10, note: 'Difficult terrain. Each turn: Dex save or Prone and concentration broken; fissures can open.' },
  'holy-aura': { name: 'Holy Aura', shape: 'circle', size: 30, look: 'holy', color: '#ffe9a8', color2: '#ffffff', strength: 0.8, concentration: true, rounds: 10, light: { bright: 30, dim: 0 }, note: 'Chosen creatures inside: advantage on all saves; attacks against them have disadvantage. A Fiend or Undead that hits one in melee: Con save or Blinded.' },
  'incendiary-cloud': { name: 'Incendiary Cloud', shape: 'circle', size: 20, look: 'mist', color: '#c8481a', color2: '#ffd24a', obscures: true, concentration: true, rounds: 10, note: 'Moves 10 ft away from the caster at the start of each of their turns; Dex save (10d8 fire, half on save).' },
  'prismatic-wall': { name: 'Prismatic Wall', shape: 'line', size: 90, width: 5, look: 'prism', strength: 1, obscures: true, rounds: 100, light: { bright: 100, dim: 100 }, note: 'Within 20 ft: Con save or Blinded for 1 minute. Each of the seven layers is a Dex save of its own.' },
  'storm-of-vengeance': { name: 'Storm of Vengeance', shape: 'circle', size: 300, look: 'storm', strength: 0.35, concentration: true, rounds: 10 },
  // 5e class features (a paladin's auras...).
  ...FEATURE_AURAS
}

const radians = (deg: number): number => (deg * Math.PI) / 180

/** The aura's geometry in squares, given where its centre is and the size of the token it follows. */
export interface AuraGeometry {
  x: number
  y: number
  shape: AuraShape
  reach: number
  width: number
  facing: number
  start: number
}

export function auraGeometry(a: Aura, centre: { x: number; y: number }, followSize: TokenSize | null, feetPerSquare = 5): AuraGeometry {
  const sq = (ft: number): number => ft / (feetPerSquare || 5)
  const half = followSize ? sizeSquares(followSize) / 2 : 0
  const shape = a.shape ?? 'circle'
  const reach = shape === 'circle' ? sq(a.size) + half : shape === 'square' ? sq(a.size) / 2 + (followSize ? half : 0) : sq(a.size)
  return {
    x: centre.x,
    y: centre.y,
    shape,
    reach,
    width: sq(a.width ?? 5),
    facing: radians(a.facing ?? 0),
    start: shape === 'cone' || shape === 'line' ? (followSize ? half : 0) : 0
  }
}

/** Is a point (in squares) inside the area? */
export function pointInAura(g: AuraGeometry, px: number, py: number): boolean {
  const dx = px - g.x
  const dy = py - g.y
  const eps = 1e-6
  switch (g.shape) {
    case 'circle':
      return Math.hypot(dx, dy) <= g.reach + eps
    case 'square':
      return Math.abs(dx) <= g.reach + eps && Math.abs(dy) <= g.reach + eps
    case 'cone':
    case 'line': {
      const ux = Math.cos(g.facing)
      const uy = Math.sin(g.facing)
      const along = dx * ux + dy * uy - g.start
      const across = Math.abs(-dx * uy + dy * ux)
      if (along <= eps || along > g.reach + eps) return false
      return g.shape === 'cone' ? across <= along / 2 + eps : across <= g.width / 2 + eps
    }
  }
}

/** Squares inside the area (a square counts when its centre is inside). */
export function auraSquares(g: AuraGeometry, grid: GridSize): Cell[] {
  const out: Cell[] = []
  const R = g.reach + g.start + g.width + 2
  for (let r = Math.max(0, Math.floor(g.y - R)); r <= Math.min(grid.rows - 1, Math.ceil(g.y + R)); r++)
    for (let c = Math.max(0, Math.floor(g.x - R)); c <= Math.min(grid.cols - 1, Math.ceil(g.x + R)); c++) if (pointInAura(g, c + 0.5, r + 0.5)) out.push({ col: c, row: r })
  return out
}

/** Is any square of a token inside? */
export function tokenInAura(g: AuraGeometry, t: { cell: string; size: string }): boolean {
  return footprint(parseCell(t.cell), t.size as TokenSize).some((c) => pointInAura(g, c.col + 0.5, c.row + 0.5))
}

/** Is every square of a token inside? */
export function tokenWhollyInAura(g: AuraGeometry, t: { cell: string; size: string }): boolean {
  return footprint(parseCell(t.cell), t.size as TokenSize).every((c) => pointInAura(g, c.col + 0.5, c.row + 0.5))
}

/** Angle in degrees from one point to another (0 = east, 90 = south). */
export function facingToward(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI)
}

/** A short id from a name: "Spirit Guardians" -> "spirit-guardians". */
export function auraIdFrom(name: string, taken: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'aura'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  return id
}

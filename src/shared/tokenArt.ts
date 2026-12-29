import { z } from 'zod'
import { EMBLEMS, RANKS, rankSvg, type EmblemPart } from './emblems'
import { BASE_SHAPES, CREATURES, CREATURE_IDS, baseShapeOf, checkOption, creatureSvg, type BaseShape } from './creatureArt'
import { checkParts, DrawnPartsSchema } from './drawnShape'
import type { FallenPose } from './creatures/fallen'
import type { Bleed } from './bleed'

/**
 * Token pictures from recipes. The app draws every picture itself from these recipes, so the
 * window never loads an image file the GM (or anyone) wrote by hand. All symbols here are simple
 * original shapes.
 */

export const ART_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

export const TOKEN_SHAPES = ['circle', 'shield', 'hexagon', 'diamond', 'square', 'rounded', 'octagon', 'pennant', 'seal'] as const
export const PATTERNS = ['plain', 'stripes', 'quarters', 'chevron', 'dots', 'ring', 'halves', 'diagonal', 'cross', 'saltire', 'checks', 'border'] as const
/** How the rim is drawn: one band, two thin bands, or a band with studs. */
export const BORDER_STYLES = ['single', 'double', 'studded'] as const
export const SIDES = ['party', 'ally', 'neutral', 'enemy'] as const
export type Side = (typeof SIDES)[number]

export const SIDE_COLORS: Record<Side, string> = { party: '#d9a93a', ally: '#4f9a5a', neutral: '#8c8a82', enemy: '#b23a32' }

/** Named colours the GM can use instead of hex. */
export const NAMED_COLORS: Record<string, string> = {
  red: '#a8322b',
  crimson: '#7d1f2a',
  orange: '#c8641e',
  amber: '#d4a017',
  gold: '#c9a23a',
  yellow: '#d8c24a',
  olive: '#6b7a2c',
  green: '#3f7a3a',
  moss: '#4d6a32',
  teal: '#2f7a76',
  cyan: '#3c9aae',
  blue: '#2f5f9e',
  navy: '#1f2f5a',
  purple: '#5e3a8c',
  violet: '#8a5cc0',
  pink: '#c0628a',
  brown: '#6e4b2c',
  tan: '#b08a5a',
  bone: '#e3d8bf',
  white: '#f2efe6',
  grey: '#7d7b75',
  gray: '#7d7b75',
  slate: '#4a5260',
  black: '#1a1714'
}

const ColorInput = z
  .string()
  .refine((s) => /^#[0-9a-fA-F]{6}$/.test(s) || s.toLowerCase() in NAMED_COLORS, {
    message: `Use "#rrggbb" or one of ${Object.keys(NAMED_COLORS).join(', ')}.`
  })

/** Is this a colour the GM may write: "#rrggbb" or a name? */
export const isColour = (c: string): boolean => /^#[0-9a-fA-F]{6}$/.test(c) || c.toLowerCase() in NAMED_COLORS

export function colorOf(c: string | undefined, fallback: string): string {
  if (!c) return fallback
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c.toLowerCase()
  return NAMED_COLORS[c.toLowerCase()] ?? fallback
}

// ------------------------------------------------------------------ symbols

type Part = EmblemPart

function starPath(cx: number, cy: number, r1: number, r2: number, n: number, rot = -Math.PI / 2): string {
  const pts: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1
    const a = rot + (i * Math.PI) / n
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`)
  }
  return `M${pts.join(' L')} Z`
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`
}

function gearPath(): string {
  const teeth = 8
  const pts: string[] = []
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2
    const r = i % 4 < 2 ? 31 : 24
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`)
  }
  return `M${pts.join(' L')} Z ${circlePath(50, 50, 10)}`
}

function sunPath(): string {
  let d = circlePath(50, 50, 15)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const w = 0.12
    const p = (r: number, da: number): string => `${(50 + Math.cos(a + da) * r).toFixed(1)} ${(50 + Math.sin(a + da) * r).toFixed(1)}`
    d += ` M${p(20, -w)} L${p(34, 0)} L${p(20, w)} Z`
  }
  return d
}

export const GLYPHS: Record<string, Part[]> = {
  sword: [{ d: 'M50 14 L56 22 L56 60 L44 60 L44 22 Z M32 60 H68 V67 H32 Z M46.5 67 H53.5 V79 H46.5 Z ' + circlePath(50, 82, 5) }],
  axe: [{ d: 'M45 16 H51 V84 H45 Z M51 22 C67 22 77 31 79 46 C70 41 60 41 51 47 Z' }],
  hammer: [{ d: 'M46 38 H54 V84 H46 Z M28 20 H72 V40 H28 Z' }],
  bow: [
    { d: 'M38 16 Q80 50 38 84', mode: 'stroke', width: 6 },
    { d: 'M38 16 L38 84', mode: 'stroke', width: 2.5 },
    { d: 'M26 50 H72 M66 43 L76 50 L66 57', mode: 'stroke', width: 4 }
  ],
  staff: [{ d: 'M42 86 L58 30', mode: 'stroke', width: 6 }, { d: circlePath(61, 22, 9) }],
  dagger: [{ d: 'M50 18 L55 26 L55 58 L45 58 L45 26 Z M36 58 H64 V64 H36 Z M47 64 H53 V78 H47 Z' }],
  shield: [{ d: 'M50 18 L76 26 C76 52 68 70 50 82 C32 70 24 52 24 26 Z' }],
  skull: [
    {
      d:
        'M50 20 C32 20 24 34 24 46 C24 56 30 62 34 64 L34 76 L66 76 L66 64 C70 62 76 56 76 46 C76 34 68 20 50 20 Z ' +
        circlePath(41, 46, 7) +
        ' ' +
        circlePath(59, 46, 7) +
        ' M50 55 L45.5 63 L54.5 63 Z M42 70 H45 V76 H42 Z M48.5 70 H51.5 V76 H48.5 Z M55 70 H58 V76 H55 Z'
    }
  ],
  flame: [{ d: 'M50 12 C58 30 72 38 70 58 C69 72 60 84 50 84 C40 84 30 73 30 60 C29 48 38 42 40 31 C46 40 46 46 50 50 C54 40 53 28 50 12 Z' }],
  paw: [
    { d: 'M50 52 C38 52 30 62 32 72 C34 80 44 80 50 78 C56 80 66 80 68 72 C70 62 62 52 50 52 Z' },
    { d: circlePath(31, 43, 6.5) + ' ' + circlePath(43, 32, 7) + ' ' + circlePath(57, 32, 7) + ' ' + circlePath(69, 43, 6.5) }
  ],
  fang: [{ d: 'M26 28 H74 L69 37 L59 72 L54 37 H46 L41 72 L31 37 Z' }],
  claw: [{ d: 'M26 80 C28 56 38 34 58 20 C48 40 42 58 40 82 Z M43 82 C47 60 57 42 76 30 C64 47 58 63 56 84 Z M59 84 C63 68 71 58 84 52 C76 64 72 74 72 86 Z' }],
  wing: [{ d: 'M18 72 C28 40 50 22 82 20 C74 31 71 38 73 45 C65 45 61 49 61 56 C53 54 47 58 47 64 C38 62 29 66 18 72 Z' }],
  eye: [{ d: 'M14 50 C30 28 70 28 86 50 C70 72 30 72 14 50 Z ' + circlePath(50, 50, 12) }, { d: circlePath(50, 50, 6) }],
  crown: [{ d: 'M22 68 L25 34 L39 50 L50 26 L61 50 L75 34 L78 68 Z M22 72 H78 V80 H22 Z' }],
  leaf: [{ d: 'M22 78 C22 44 44 22 80 20 C80 56 58 78 24 80 Z' }, { d: 'M27 75 L64 38', mode: 'stroke', width: 3 }],
  droplet: [{ d: 'M50 14 C60 33 72 45 72 60 C72 73 62 84 50 84 C38 84 28 73 28 60 C28 45 40 33 50 14 Z' }],
  moon: [{ d: 'M62 16 C40 18 25 33 25 52 C25 71 40 86 62 86 C49 77 42 65 42 51 C42 37 49 25 62 16 Z' }],
  star: [{ d: starPath(50, 52, 34, 14, 5) }],
  sun: [{ d: sunPath() }],
  horns: [
    { d: 'M24 22 C20 44 31 58 44 60 L44 51 C36 49 31 39 33 24 Z M76 22 C80 44 69 58 56 60 L56 51 C64 49 69 39 67 24 Z' },
    { d: 'M37 55 C37 72 44 82 50 82 C56 82 63 72 63 55 Z' }
  ],
  gear: [{ d: gearPath() }],
  tentacle: [{ d: 'M30 84 C28 62 56 66 56 46 C56 30 38 28 38 40 C38 47 48 48 48 42', mode: 'stroke', width: 9 }],
  swirl: [{ d: 'M50 50 m0 -4 a4 4 0 1 1 -4 4 a10 10 0 0 1 10 -10 a16 16 0 0 1 16 16 a22 22 0 0 1 -22 22 a28 28 0 0 1 -28 -28', mode: 'stroke', width: 6 }],
  club: [{ d: 'M38 84 L46 84 L58 30 C62 18 75 17 77 28 C79 37 68 43 61 40 Z' }],
  butterfly: [
    { d: 'M50 44 C36 20 16 25 21 44 C24 55 36 54 50 50 C64 54 76 55 79 44 C84 25 64 20 50 44 Z M50 53 C40 57 29 65 35 75 C41 82 48 71 50 61 C52 71 59 82 65 75 C71 65 60 57 50 53 Z' },
    { d: 'M50 32 V78', mode: 'stroke', width: 4 }
  ],
  helm: [{ d: 'M24 58 C24 34 35 20 50 20 C65 20 76 34 76 58 L76 78 L60 78 L60 58 L40 58 L40 78 L24 78 Z M47 26 H53 V50 H47 Z' }],
  heart: [{ d: 'M50 80 C20 60 18 40 30 30 C40 22 48 28 50 36 C52 28 60 22 70 30 C82 40 80 60 50 80 Z' }],
  potion: [{ d: 'M43 16 H57 V35 C69 41 75 52 73 64 C71 77 61 84 50 84 C39 84 29 77 27 64 C25 52 31 41 43 35 Z' }],
  key: [{ d: circlePath(36, 50, 14) + ' ' + circlePath(36, 50, 6) + ' M48 46 H82 V54 H76 V62 H70 V54 H64 V60 H58 V54 H48 Z' }],
  lantern: [{ d: 'M42 18 H58 V26 H42 Z M36 26 H64 L68 70 H32 Z M30 70 H70 V78 H30 Z ' + circlePath(50, 48, 8) }],
  web: [
    {
      d: 'M50 16 V84 M16 50 H84 M26 26 L74 74 M74 26 L26 74 M50 30 L64 36 L70 50 L64 64 L50 70 L36 64 L30 50 L36 36 Z M50 40 L57 43 L60 50 L57 57 L50 60 L43 57 L40 50 L43 43 Z',
      mode: 'stroke',
      width: 2.5
    }
  ],
  mask: [{ d: 'M18 34 C34 28 66 28 82 34 C82 58 70 72 50 72 C30 72 18 58 18 34 Z ' + circlePath(37, 46, 7) + ' ' + circlePath(63, 46, 7) }],
  // The second set (emblems.ts): soldiers' kit, beasts, heraldry, things.
  ...EMBLEMS
}

export const GLYPH_NAMES = Object.keys(GLYPHS)

/** Creature types (from monster stat blocks) and the symbol and colour a token gets for each. */
export const CREATURE_TYPES: Record<string, { glyph: string; color: string; accent: string }> = {
  aberration: { glyph: 'tentacle', color: '#4a2f5e', accent: '#7a5a8e' },
  beast: { glyph: 'paw', color: '#6b4a2c', accent: '#9a7448' },
  celestial: { glyph: 'sun', color: '#b08f3a', accent: '#e8d48a' },
  construct: { glyph: 'gear', color: '#5a5e66', accent: '#8a8f98' },
  dragon: { glyph: 'claw', color: '#7a2a24', accent: '#b0503a' },
  elemental: { glyph: 'swirl', color: '#2f5f7a', accent: '#5a92ae' },
  fey: { glyph: 'butterfly', color: '#3f6a4a', accent: '#8ac08a' },
  fiend: { glyph: 'horns', color: '#5e1c1c', accent: '#9a3a2a' },
  giant: { glyph: 'club', color: '#6a5a3e', accent: '#9a8a64' },
  humanoid: { glyph: 'helm', color: '#4e5662', accent: '#7c8794' },
  monstrosity: { glyph: 'fang', color: '#5a3e2a', accent: '#8e6a44' },
  ooze: { glyph: 'droplet', color: '#3e6a2a', accent: '#7aa64a' },
  plant: { glyph: 'leaf', color: '#2f5a2a', accent: '#5e8e44' },
  undead: { glyph: 'skull', color: '#2e2e36', accent: '#5e5e6e' }
}

// ------------------------------------------------------------------ recipes

export const SvgArtSchema = z.object({
  kind: z.literal('svg'),
  shape: z.enum(TOKEN_SHAPES).default('circle'),
  color: ColorInput.default('#6e4b2c').describe('Background'),
  accent: ColorInput.optional().describe('Pattern colour'),
  pattern: z.enum(PATTERNS).default('plain'),
  glyph: z.string().optional().describe(`One of: ${GLYPH_NAMES.join(', ')}`),
  initials: z.string().max(3).optional().describe('1 to 3 letters, instead of (or under) a glyph'),
  glyphColor: ColorInput.optional().describe('Default: light or dark, whichever stands out'),
  side: z.enum(SIDES).default('enemy').describe('Border colour by side: party, ally, neutral or enemy'),
  borderColor: ColorInput.optional().describe('A border colour of its own instead of the side colour'),
  borderStyle: z.enum(BORDER_STYLES).optional().describe('single (default), double or studded'),
  rank: z.enum(RANKS).optional().describe('A rank mark under the symbol: bar, two-bars, chevron, two-chevrons, star, two-stars'),
  badge: z.string().optional().describe('A second, small symbol in a disc at the top right (any symbol name)')
})

const PixelRow = z.string().min(1).max(64)

export const PixelArtSchema = z.object({
  kind: z.literal('pixel'),
  /** Each palette key is one character; "." is always see-through. */
  palette: z.record(z.string().length(1), ColorInput),
  /** Rows of palette characters, all the same length (8 to 64). Give frames instead for an idle loop. */
  grid: z.array(PixelRow).min(8).max(64).optional(),
  /** Up to 4 frames (each a grid) for a slow idle loop. */
  frames: z.array(z.array(PixelRow).min(8).max(64)).min(1).max(4).optional(),
  fps: z.number().min(0.5).max(8).default(2),
  outline: z.boolean().default(false).describe('Add a dark outline around the figure'),
  side: z.enum([...SIDES, 'none'] as [string, ...string[]]).default('none').describe('Ring by side, or none so the art fills its squares'),
  background: ColorInput.optional().describe('Fill behind see-through pixels (default none)'),
  /** Stand on a square base (rimmed in the side's colour) like a creature sprite, filling its squares. */
  base: z.boolean().optional()
})

/** A creature sprite: a top-down drawing that fills its squares and stands on a square base (see creatureArt). */
export const CreatureArtSchema = z.object({
  kind: z.literal('creature'),
  template: z.enum(CREATURE_IDS as [string, ...string[]]),
  /** One of the template's colour presets (default: its first). */
  preset: z.string().max(40).optional(),
  /** The template's colour slots, overriding the preset. */
  colors: z.record(z.string(), ColorInput).optional(),
  /** The template's options (horns, heads, weapon...). */
  options: z.record(z.string(), z.union([z.string().max(40), z.number(), z.boolean()])).optional(),
  /** Parts the GM drew itself, over (or under) the template's own drawing. */
  parts: DrawnPartsSchema.optional(),
  /** Colour of the base's rim. */
  side: z.enum(SIDES).default('enemy'),
  borderColor: ColorInput.optional(),
  /** The base: a rounded square (monsters' default) or a round disc (people's default). */
  baseShape: z.enum(BASE_SHAPES).optional(),
  /** The base's fill (default a dark, see-through brown). */
  baseColor: ColorInput.optional(),
  /** A small symbol in a disc at the base's lower right (any symbol name), in badgeColor (default the rim colour). */
  badge: z.string().optional(),
  badgeColor: ColorInput.optional(),
  /** Riding a horse: the drawing sits on a horse of this coat (animal presets), markings and barding. */
  mount: z
    .object({
      kind: z.enum(['horse', 'pony', 'warhorse']).optional(),
      coat: z.string().max(30).optional(),
      markings: z.string().max(30).optional(),
      barding: z.enum(['none', 'caparison', 'plate']).optional()
    })
    .optional()
})

export const ArtRecipeSchema = z.discriminatedUnion('kind', [SvgArtSchema, PixelArtSchema, CreatureArtSchema])

/** tokens/<id>.json */
export const ArtFileSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(ART_ID_RE),
  name: z.string().max(80).optional(),
  /** Made for a monster from the rules library. */
  monster: z.string().max(120).optional(),
  /** Every token with one of these names (any number: "Bandit", "Bandit 3") wears this picture instead of its automatic sprite. */
  forNames: z.array(z.string().min(1).max(60)).max(20).optional(),
  art: ArtRecipeSchema
})
export type SvgArt = z.infer<typeof SvgArtSchema>
export type PixelArt = z.infer<typeof PixelArtSchema>
export type CreatureArt = z.infer<typeof CreatureArtSchema>
export type ArtRecipe = z.infer<typeof ArtRecipeSchema>
export type ArtFile = z.infer<typeof ArtFileSchema>

export class ArtError extends Error {}

/** Extra checks a schema can't express. Throws ArtError naming the row and column. */
export function checkArt(a: ArtRecipe): void {
  if (a.kind === 'creature') {
    const t = CREATURES[a.template]
    if (a.badge && !GLYPHS[a.badge]) throw new ArtError(`There is no symbol "${a.badge}" for the badge. Symbols: ${GLYPH_NAMES.join(', ')}.`)
    if (a.preset && !t.presets[a.preset]) throw new ArtError(`${t.name} has no preset "${a.preset}". Presets: ${Object.keys(t.presets).join(', ')}.`)
    for (const k of Object.keys(a.colors ?? {})) if (!(k in t.slots)) throw new ArtError(`${t.name} has no colour "${k}". Colours: ${Object.keys(t.slots).join(', ')}.`)
    for (const [k, v] of Object.entries(a.options ?? {})) {
      const bad = checkOption(t, k, v)
      if (bad) throw new ArtError(bad)
    }
    if (a.template === 'drawn' && !a.parts) throw new ArtError('The template "drawn" is nothing but your own parts: give parts.')
    const wrong = a.parts && checkParts(a.parts, (c) => c in t.slots || isColour(c))
    if (wrong) throw new ArtError(wrong)
    return
  }
  if (a.kind === 'svg') {
    if (a.glyph && !GLYPHS[a.glyph]) throw new ArtError(`There is no symbol "${a.glyph}". Symbols: ${GLYPH_NAMES.join(', ')}.`)
    if (a.badge && !GLYPHS[a.badge]) throw new ArtError(`There is no symbol "${a.badge}" for the badge. Symbols: ${GLYPH_NAMES.join(', ')}.`)
    if (a.initials && !/^[\p{L}\p{N}]{1,3}$/u.test(a.initials)) throw new ArtError('initials: use 1 to 3 letters or digits.')
    return
  }
  const frames = a.frames ?? (a.grid ? [a.grid] : [])
  if (!frames.length) throw new ArtError('Give grid (rows of palette letters) or frames.')
  if (a.frames && a.grid) throw new ArtError('Give grid or frames, not both.')
  for (const k of Object.keys(a.palette)) if (k === '.' || k === ' ') throw new ArtError(`Palette key "${k}" is reserved for see-through.`)
  const w = frames[0][0].length
  const h = frames[0].length
  if (w < 8 || w > 64) throw new ArtError(`Rows must be 8 to 64 characters long; row 1 has ${w}.`)
  frames.forEach((f, fi) => {
    const where = frames.length > 1 ? `frame ${fi + 1}, ` : ''
    if (f.length !== h) throw new ArtError(`${where}has ${f.length} rows; frame 1 has ${h}. Every frame must be the same size.`)
    f.forEach((row, ri) => {
      if (row.length !== w) throw new ArtError(`${where}row ${ri + 1} has ${row.length} characters; it must have ${w} like row 1.`)
      for (let ci = 0; ci < row.length; ci++) {
        const ch = row[ci]
        if (ch === '.' || ch === ' ') continue
        if (!(ch in a.palette)) throw new ArtError(`${where}row ${ri + 1}, column ${ci + 1}: "${ch}" is not in the palette (${Object.keys(a.palette).join(' ')}; "." is see-through).`)
      }
    })
  })
}

export function pixelFrames(a: PixelArt): string[][] {
  return a.frames ?? (a.grid ? [a.grid] : [])
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}

function shadeHex(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): string => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function outlinePath(shape: SvgArt['shape'], inset: number): string {
  const a = inset
  const b = 100 - inset
  const m = 50
  switch (shape) {
    case 'circle':
      return circlePath(m, m, m - inset)
    case 'shield':
      return `M${m} ${a} L${b} ${a + 10} C${b} ${m + 12} ${m + 22} ${b - 8} ${m} ${b} C${m - 22} ${b - 8} ${a} ${m + 12} ${a} ${a + 10} Z`
    case 'hexagon': {
      const r = m - inset
      const pts = [0, 1, 2, 3, 4, 5].map((i) => {
        const t = (Math.PI / 3) * i - Math.PI / 2
        return `${(m + Math.cos(t) * r).toFixed(1)} ${(m + Math.sin(t) * r).toFixed(1)}`
      })
      return `M${pts.join(' L')} Z`
    }
    case 'diamond':
      return `M${m} ${a} L${b} ${m} L${m} ${b} L${a} ${m} Z`
    case 'square':
      return `M${a} ${a} H${b} V${b} H${a} Z`
    case 'rounded': {
      const r = 16
      return `M${a + r} ${a} H${b - r} Q${b} ${a} ${b} ${a + r} V${b - r} Q${b} ${b} ${b - r} ${b} H${a + r} Q${a} ${b} ${a} ${b - r} V${a + r} Q${a} ${a} ${a + r} ${a} Z`
    }
    case 'octagon': {
      const r = (m - inset) / Math.cos(Math.PI / 8)
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const t = (Math.PI / 4) * i + Math.PI / 8
        return `${(m + Math.cos(t) * r).toFixed(1)} ${(m + Math.sin(t) * r).toFixed(1)}`
      })
      return `M${pts.join(' L')} Z`
    }
    case 'pennant':
      // A hanging banner with a notched foot.
      return `M${a} ${a} H${b} V${b} L${m} ${b - 16} L${a} ${b} Z`
    case 'seal': {
      // A scalloped seal: little lobes round a disc.
      const n = 24
      const R = m - inset - 2
      let d = ''
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2 - Math.PI / 2
        const x = (m + Math.cos(t) * R).toFixed(1)
        const y = (m + Math.sin(t) * R).toFixed(1)
        d += i === 0 ? `M${x} ${y}` : ` A${(Math.PI * R / n).toFixed(1)} ${(Math.PI * R / n).toFixed(1)} 0 0 1 ${x} ${y}`
      }
      return d + ' Z'
    }
  }
}

function patternSvg(p: SvgArt['pattern'], accent: string): string {
  switch (p) {
    case 'plain':
      return ''
    case 'stripes': {
      let s = ''
      for (let x = -100; x < 200; x += 20) s += `<path d="M${x} 100 L${x + 100} 0" stroke="${accent}" stroke-width="7" opacity="0.55"/>`
      return s
    }
    case 'quarters':
      return `<path d="M50 0 H100 V50 H50 Z M0 50 H50 V100 H0 Z" fill="${accent}" opacity="0.6"/>`
    case 'chevron':
      return `<path d="M0 30 L50 62 L100 30 L100 50 L50 82 L0 50 Z" fill="${accent}" opacity="0.6"/>`
    case 'dots': {
      let s = ''
      for (let y = 10; y < 100; y += 18) for (let x = (y / 18) % 2 ? 19 : 10; x < 100; x += 18) s += `<circle cx="${x}" cy="${y}" r="3.2" fill="${accent}" opacity="0.6"/>`
      return s
    }
    case 'ring':
      return `<path d="${circlePath(50, 50, 33)}" fill="none" stroke="${accent}" stroke-width="6" opacity="0.65"/>`
    case 'halves':
      return `<path d="M50 0 H100 V100 H50 Z" fill="${accent}" opacity="0.6"/>`
    case 'diagonal':
      return `<path d="M0 0 H100 V100 Z" fill="${accent}" opacity="0.6"/>`
    case 'cross':
      return `<path d="M42 0 H58 V100 H42 Z M0 42 H100 V58 H0 Z" fill="${accent}" opacity="0.6"/>`
    case 'saltire':
      return `<path d="M0 0 L100 100 M100 0 L0 100" stroke="${accent}" stroke-width="15" opacity="0.6"/>`
    case 'checks': {
      let s = ''
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x + y) % 2) s += `M${x * 20} ${y * 20} h20 v20 h-20 Z `
      return `<path d="${s.trim()}" fill="${accent}" opacity="0.5"/>`
    }
    case 'border':
      // Drawn by buildSvg along the token's own outline.
      return ''
  }
}

function glyphSvg(parts: Part[], transform: string, ink: string): string {
  let out = `<g transform="${transform}">`
  for (const p of parts) {
    if (p.mode === 'stroke') out += `<path d="${p.d}" fill="none" stroke="${ink}" stroke-width="${p.width ?? 5}" stroke-linecap="round" stroke-linejoin="round"/>`
    else out += `<path d="${p.d}" fill="${ink}" fill-rule="${p.rule ?? 'evenodd'}"/>`
  }
  return out + '</g>'
}

const at = (x: number, y: number, k: number): string => `translate(${x} ${y}) scale(${k}) translate(-50 -50)`

/** The SVG text for a simple token. 100 × 100, see-through outside the shape. */
export function buildSvg(a: SvgArt): string {
  const color = colorOf(a.color, '#6e4b2c')
  const accent = colorOf(a.accent, shadeHex(color, 1.45))
  const border = colorOf(a.borderColor, SIDE_COLORS[a.side])
  const ink = colorOf(a.glyphColor, luminance(color) > 0.28 ? '#1b140d' : '#f6efe0')
  const shape = outlinePath(a.shape, 5)
  const parts: string[] = []
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">')
  parts.push(`<defs><clipPath id="c"><path d="${shape}"/></clipPath><radialGradient id="g" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="1" stop-color="#000000" stop-opacity="0.25"/></radialGradient></defs>`)
  parts.push(`<path d="${shape}" fill="${color}"/>`)
  const bordure = a.pattern === 'border' ? `<path d="${shape}" fill="none" stroke="${accent}" stroke-width="26" opacity="0.6"/>` : ''
  parts.push(`<g clip-path="url(#c)">${patternSvg(a.pattern, accent)}${bordure}<rect width="100" height="100" fill="url(#g)"/></g>`)
  const glyph = a.glyph ? GLYPHS[a.glyph] : undefined
  const text = a.initials ? esc(a.initials.toUpperCase()) : ''
  const rank = a.rank && a.rank !== 'none' ? a.rank : undefined
  const font = 'font-family="Palatino Linotype, Book Antiqua, Georgia, serif" font-weight="700"'
  const letters = (y: number, size: number): string => `<text x="50" y="${y}" text-anchor="middle" dominant-baseline="central" ${font} font-size="${size}" fill="${ink}">${text}</text>`
  // The symbol shrinks upwards to make room for letters and a rank mark underneath.
  if (glyph && text && rank) {
    parts.push(glyphSvg(glyph, at(50, 37, 0.5), ink), letters(65, 17), rankSvg(rank, 80, ink))
  } else if (glyph && text) {
    parts.push(glyphSvg(glyph, at(50, 40, 0.55), ink), letters(77, 20))
  } else if (glyph && rank) {
    parts.push(glyphSvg(glyph, at(50, 43, 0.6), ink), rankSvg(rank, 79, ink))
  } else if (glyph) {
    parts.push(glyphSvg(glyph, at(50, 50, 0.72), ink))
  } else if (text && rank) {
    parts.push(letters(45, text.length > 2 ? 28 : 34), rankSvg(rank, 75, ink))
  } else if (text) {
    parts.push(letters(50, text.length > 2 ? 30 : 38))
  } else if (rank) {
    parts.push(rankSvg(rank, 50, ink))
  }
  // The rim: a dark edge, then the coloured band (single, double or studded).
  parts.push(`<path d="${shape}" fill="none" stroke="#120d08" stroke-width="9"/>`)
  const style = a.borderStyle ?? 'single'
  if (style === 'double') {
    parts.push(`<path d="${shape}" fill="none" stroke="${border}" stroke-width="2.6"/>`)
    parts.push(`<path d="${outlinePath(a.shape, 9.5)}" fill="none" stroke="${border}" stroke-width="1.8"/>`)
  } else {
    parts.push(`<path d="${shape}" fill="none" stroke="${border}" stroke-width="5"/>`)
    if (style === 'studded') parts.push(`<path d="${shape}" fill="none" stroke="#120d08" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="0.1 8.2"/>`)
  }
  // A badge: a second, small symbol in a rim-coloured disc at the top right.
  const badge = a.badge ? GLYPHS[a.badge] : undefined
  if (badge) {
    parts.push(`<circle cx="80" cy="20" r="14" fill="${border}" stroke="#120d08" stroke-width="2.5"/>`)
    parts.push(glyphSvg(badge, at(80, 20, 0.2), luminance(border) > 0.28 ? '#1b140d' : '#f6efe0'))
  }
  parts.push('</svg>')
  return parts.join('')
}

/** A creature sprite as an SVG (named colours turned into hex). With base: on its base, as on the map. */
export function creatureArtSvg(a: CreatureArt, o: { phase?: number; base?: boolean; px?: number; only?: 'figure' | 'shadow' | 'badge'; fallen?: FallenPose; bleed?: Bleed } = {}): string {
  const colors = a.colors ? Object.fromEntries(Object.entries(a.colors).map(([k, v]) => [k, colorOf(v, '#7f7f7f')])) : undefined
  const rim = a.borderColor ? colorOf(a.borderColor, SIDE_COLORS.enemy) : SIDE_COLORS[a.side]
  const glyph = a.badge ? GLYPHS[a.badge] : undefined
  const ink = colorOf(a.badgeColor, rim)
  const named = (c: string | undefined): string | undefined => (c && c !== 'none' && isColour(c) && !(c in CREATURES[a.template].slots) ? colorOf(c, '#7f7f7f') : c)
  const parts = a.parts?.map((p) => ({ ...p, fill: named(p.fill), edge: named(p.edge) }))
  return creatureSvg(
    { ...a, colors, parts, borderColor: a.borderColor ? rim : undefined, baseColor: a.baseColor ? colorOf(a.baseColor, '#1a120b') : undefined },
    { ...o, ...(glyph ? { badge: (transform: string) => glyphSvg(glyph, transform, ink) } : {}) }
  )
}

/** A picture that stands on a base (creature sprites, and pixel art with base): the base's rim colour and shape, else null. */
export function baseOf(a: ArtRecipe | undefined): { rim: string; shape: BaseShape } | null {
  if (!a) return null
  if (a.kind === 'creature') return { rim: a.borderColor ? colorOf(a.borderColor, SIDE_COLORS.enemy) : SIDE_COLORS[a.side], shape: baseShapeOf(a) }
  if (a.kind === 'pixel' && a.base) return { rim: SIDE_COLORS[(a.side === 'none' ? 'enemy' : a.side) as Side], shape: 'square' }
  return null
}

/** A picture that stands on a base: the base's rim colour, else null. */
export function baseRim(a: ArtRecipe | undefined): string | null {
  return baseOf(a)?.rim ?? null
}

/** The look that wakes a person sprite's weapon (Rimebrand lit), and the glow it gets when the sprite sets none. */
export const LIT_LOOK = 'frost-blade'
export const LIT_GLOW = '#4fb4ff'

/** A person sprite with its weapon lit (for as long as the frost-blade look is on), or null when nothing changes. */
export function litSprite(a: ArtRecipe | undefined): CreatureArt | null {
  if (!a || a.kind !== 'creature' || a.template !== 'person' || a.options?.lit === true) return null
  return { ...a, options: { ...(a.options ?? {}), lit: true }, colors: { ...(a.colors ?? {}), ...(a.colors?.glow ? {} : { glow: LIT_GLOW }) } }
}

/**
 * Tokens wearing a person sprite whose lasting looks include the frost-blade look get the lit version
 * (a key of its own, so the window redraws it when the look comes and goes).
 */
export function applyLitSprites<T extends { art?: string; looks?: string[] }>(scene: { tokens: T[] }, art: Record<string, ArtRecipe>): void {
  scene.tokens = scene.tokens.map((tk) => {
    if (!tk.art || !tk.looks?.some((l) => l.split(':')[0] === LIT_LOOK)) return tk
    const lit = litSprite(art[tk.art])
    if (!lit) return tk
    const key = `${tk.art}~lit`
    art[key] = lit
    return { ...tk, art: key }
  })
}

/** Any picture as an SVG, for saving next to the recipe. */
export function artSvg(a: ArtRecipe): string {
  return a.kind === 'svg' ? buildSvg(a) : a.kind === 'pixel' ? pixelSvg(a) : creatureArtSvg(a, { base: true, px: 400 })
}

/** Pixel art as an SVG (crisp squares), one SVG per frame. For saving next to the recipe. */
export function pixelSvg(a: PixelArt, frame = 0): string {
  const f = pixelFrames(a)[frame] ?? pixelFrames(a)[0]
  const h = f.length
  const w = f[0].length
  const ringed = a.side !== 'none' && !a.base
  const pad = ringed ? Math.ceil(w * 0.12) : 0
  const W = w + pad * 2
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h + pad * 2}" width="${W * 8}" height="${(h + pad * 2) * 8}" shape-rendering="crispEdges">`]
  if (ringed) {
    const r = W / 2 - 0.5
    parts.push(`<circle cx="${W / 2}" cy="${(h + pad * 2) / 2}" r="${r}" fill="${colorOf(a.background, '#1b140d')}" stroke="${SIDE_COLORS[a.side as Side]}" stroke-width="${Math.max(1, W / 24)}"/>`)
  } else if (a.background) parts.push(`<rect width="${W}" height="${h}" fill="${colorOf(a.background, '#000000')}"/>`)
  const solid = (x: number, y: number): boolean => {
    const ch = f[y]?.[x]
    return !!ch && ch !== '.' && ch !== ' '
  }
  if (a.outline) {
    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= w; x++) {
        if (solid(x, y)) continue
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) parts.push(`<rect x="${x + pad}" y="${y + pad}" width="1" height="1" fill="#120d08"/>`)
      }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue
      parts.push(`<rect x="${x + pad}" y="${y + pad}" width="1" height="1" fill="${colorOf(a.palette[f[y][x]], '#ff00ff')}"/>`)
    }
  parts.push('</svg>')
  return parts.join('')
}

/** 2e trait → creature type, the telling ones first ("fiend, humanoid" is a fiend; its "beast" is a magical one). */
const TRAIT_TYPES: [RegExp, string][] = [
  [/^(undead|ghost|zombie|skeleton|vampire|wraith|ghoul)$/, 'undead'],
  [/^(construct|automaton|clockwork|golem)$/, 'construct'],
  [/^ooze$/, 'ooze'],
  [/^(fiend|devil|demon|daemon|sahkil|velstrac|qlippoth|div|asura|rakshasa|oni)$/, 'fiend'],
  [/^(celestial|angel|archon|azata|agathion)$/, 'celestial'],
  [/^(animal|dinosaur)$/, 'beast'],
  [/^dragon$/, 'dragon'],
  [/^aberration$/, 'aberration'],
  [/^(plant|fungus|leshy)$/, 'plant'],
  [/^(elemental|genie)$/, 'elemental'],
  [/^(fey|hag|nymph|gremlin|sprite)$/, 'fey'],
  [/^(giant|troll)$/, 'giant'],
  [/^beast$/, 'monstrosity'],
  [/^humanoid$/, 'humanoid'],
  [/^monitor$/, 'celestial']
]

/** Size and creature type from a monster's summary line in the rules library ("Large Aberration, ..." or "CR 4 · Medium Elemental · ..."). */
export function monsterKind(summary: string): { size?: string; type?: string } {
  // a 2e line opens with the level and the traits: "Creature 8; medium, aeon, monitor; Perception +19"
  const pf = /^Creature -?\d+; ([^;]*);/i.exec(summary)
  if (pf) {
    const traits = pf[1].split(',').map((w) => w.trim().toLowerCase())
    const type = TRAIT_TYPES.find(([re]) => traits.some((w) => re.test(w)))?.[1]
    return { size: traits.find((w) => /^(tiny|small|medium|large|huge|gargantuan)$/.test(w)), type }
  }
  const m = /\b(Tiny|Small|Medium|Large|Huge|Gargantuan)\b(?:\s+or\s+(?:Tiny|Small|Medium|Large|Huge|Gargantuan))?\s+(?:\w+\s+)?(Aberration|Beast|Celestial|Construct|Dragon|Elemental|Fey|Fiend|Giant|Humanoid|Monstrosity|Ooze|Plant|Undead)s?\b/i.exec(summary)
  if (m) return { size: m[1].toLowerCase(), type: m[2].toLowerCase() }
  const t = /\b(Aberration|Beast|Celestial|Construct|Dragon|Elemental|Fey|Fiend|Giant|Humanoid|Monstrosity|Ooze|Plant|Undead)\b/i.exec(summary)
  const s = /\b(Tiny|Small|Medium|Large|Huge|Gargantuan)\b/i.exec(summary)
  return { size: s?.[1].toLowerCase(), type: t?.[1].toLowerCase() }
}

/** A simple token for a monster: the symbol and colours of its creature type, an enemy border, its initials. */
export function monsterArt(name: string, type: string | undefined, side: Side = 'enemy'): SvgArt {
  const t = CREATURE_TYPES[type ?? ''] ?? { glyph: 'eye', color: '#4e4a44', accent: '#7a756c' }
  const initials = name
    .split(/[\s-]+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return SvgArtSchema.parse({ kind: 'svg', shape: type === 'dragon' || type === 'fiend' ? 'shield' : 'circle', color: t.color, accent: t.accent, pattern: 'ring', glyph: t.glyph, initials: initials || undefined, side })
}

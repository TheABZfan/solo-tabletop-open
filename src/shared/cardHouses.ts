import { K, P, box, clamp, eyeOf, f, flat, frontQuad, inkW, light, line, mix, poly, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import { doorstep, houseEnd, roofSlope, snowCap, sunSide } from './cardRich'
import { DOOR_W, WINDOW_W, type FarWindow, type HousePlan } from './cardStreet'
import { greatRoom, type EastKind } from './cardEast'
import type { CardHouses, CardPart, CardWealth } from './places'

/**
 * How people build in other parts of the world (2026-12-23): brick manors with sash windows, tall town houses of cream
 * plaster and red beams, grey timber filled with patterned brick, warm rubble stone under slate.
 * A wall is painted by `wall`, whichever way it faces: `at` turns metres along it, up it and out from it into the picture.
 * The timbered houses the app has always drawn are in cardRich.ts.
 */

export type HouseKind = Exclude<CardHouses, 'timber'>
/** Those that are painted here; the eastern ones are built in cardEastHomes.ts. */
export type WallKind = Exclude<HouseKind, EastKind>
export type At = (u: number, y: number, out?: number) => Pt
type Span = [number, number]

interface Ways {
  fronts: string[]
  roofs: string[]
  /** How far each storey stands out over the one below. */
  jetty: number
  /** Roof height for each metre of width, and at most. */
  pitch: [number, number]
}
export const WAYS: Record<WallKind, Ways> = {
  brick: { fronts: ['#9c5746', '#a5624e', '#8f4f42', '#a36652'], roofs: ['#8a5a44', '#7c4c3a', '#94634c'], jetty: 0, pitch: [0.42, 3.2] },
  townhouse: { fronts: ['#efdfc0', '#e8cfa2', '#f1e6d2', '#dfc096', '#e6cdb8'], roofs: ['#b4553c', '#a84b36', '#bd6449'], jetty: 0.28, pitch: [0.62, 5] },
  patterned: { fronts: ['#cf9c70', '#c99065', '#d4a87e'], roofs: ['#8c604a', '#7d5542', '#966a50'], jetty: 0.42, pitch: [0.55, 4.6] },
  stone: { fronts: ['#c4a680', '#b99c7a', '#cdb390', '#bfa58c'], roofs: ['#565c66', '#4d535d', '#62676e'], jetty: 0, pitch: [0.46, 3.6] }
}
const EASTERN: Record<EastKind, Pick<Ways, 'fronts' | 'roofs'>> = {
  chinese: { fronts: ['#e6dcc6', '#d9c9ac', '#c9bfae', '#e0cfae'], roofs: ['#50565a', '#5c5f60', '#466056', '#4a4e58'] },
  japanese: { fronts: ['#ece4d2', '#dccfae', '#e6dcc8', '#d2c096'], roofs: ['#4e555e', '#5c636b', '#565048', '#454c56'] },
  indian: { fronts: ['#d8957a', '#ddb46c', '#e9dcc0', '#86a9c0', '#cf7f5c'], roofs: ['#b8603e', '#d6a840', '#e8d9b8', '#6f9a86'] }
}
const COLOURS: Record<HouseKind, Pick<Ways, 'fronts' | 'roofs'>> = { ...WAYS, ...EASTERN }
const KINDS = Object.keys(COLOURS)
/** The way a building is built, when its style names one. */
export const houseKind = (style?: string): HouseKind | undefined => (style && KINDS.includes(style) ? (style as HouseKind) : undefined)
export const houseColours = (kind: HouseKind): [fronts: string[], roofs: string[]] => [COLOURS[kind].fronts, COLOURS[kind].roofs]
/** Fronts with no row of windows of their own. */
export const PLAIN_FRONT = new Set(['flat', 'battlement', 'cone', 'dome', 'ruined', 'ruins', 'church', 'abbey'])
/** A church, an abbey or a great building of the east: too large for a house's place. */
export const isHoly = (p: CardPart): boolean => p.part === 'building' && !!holyRoom(p.style)
/** The room one takes: half its width, and how deep it is. */
export const holyRoom = (style?: string): [half: number, deep: number] | undefined => (style === 'church' ? [3.7, 8] : style === 'abbey' ? [8, 9] : greatRoom(style))

export const GROUND = 3.1
const between = (a: number, b: number, t: number): number => a + (b - a) * t

// ---------------------------------------------------------------- what walls are made of

const pathOf = (shapes: Pt[][], close = true): string => shapes.map((s) => `M${s.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')}${close ? ' Z' : ''}`).join(' ')
/** Many small shapes of one colour, as one. */
export const many = (c: Ctx, shapes: Pt[][], fill: string, opacity: number): void => {
  if (shapes.length) raw(c, `<path d="${pathOf(shapes)}" fill="${fill}" opacity="${opacity}"/>`)
}
export const strokes = (c: Ctx, lines: Pt[][], ink: string, sw: number, opacity = 1): void => {
  if (lines.length) raw(c, `<path d="${pathOf(lines, false)}" fill="none" stroke="${ink}" stroke-width="${f(sw)}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`)
}
export const patch = (at: At, a: number, b: number, y0: number, y1: number, out = 0): Pt[] => [at(a, y0, out), at(b, y0, out), at(b, y1, out), at(a, y1, out)]

/** Courses of brick, some darker and some paler than the rest. */
function bricks(c: Ctx, at: At, [a, b]: Span, [y0, y1]: Span, k: number): void {
  const row = k > 40 ? 0.15 : k > 18 ? 0.3 : 0.6
  const courses: Pt[][] = []
  for (let y = y0 + row; y < y1 - 0.02; y += row) courses.push([at(a, y), at(b, y)])
  // The upright joints show only close by.
  if (k > 40)
    for (let y = y0, n = 0; y < y1 - 0.02; y += row, n++) for (let u = a + (n % 2 ? 0.15 : 0.3); u < b; u += 0.3) courses.push([at(u, y), at(u, Math.min(y1, y + row))])
  strokes(c, courses, '#e8d4bc', Math.max(0.4, 0.012 * k), 0.32)
  const [dark, pale]: Pt[][][] = [[], []]
  for (let i = 0; i < Math.min(170, (b - a) * (y1 - y0) * 3.6); i++) {
    const y = y0 + Math.floor((c.r() * (y1 - y0)) / row) * row
    const n = Math.round((y - y0) / row)
    const u = Math.max(a, a + (n % 2 ? 0.15 : 0) + Math.floor((c.r() * (b - a - 0.3)) / 0.3) * 0.3)
    ;(c.r() < 0.55 ? dark : pale).push(patch(at, u, Math.min(b, u + 0.3), y + 0.01, Math.min(y1, y + row - 0.01)))
  }
  many(c, dark, '#4a1c14', 0.16)
  many(c, pale, '#ffd9b8', 0.16)
}

/** Rough stones in uneven courses. */
export function rubble(c: Ctx, at: At, [a, b]: Span, [y0, y1]: Span, k: number): void {
  const row = k > 30 ? 0.34 : 0.62
  const tones: Pt[][][] = [[], [], []]
  const seams: Pt[][] = []
  for (let y = y0; y < y1 - 0.05; y += row) {
    const top = Math.min(y1, y + row)
    for (let u = a - c.r() * 0.3; u < b; ) {
      const w = row * (0.9 + c.r() * 1.3)
      const [p, q] = [Math.max(a, u + 0.02), Math.min(b, u + w - 0.02)]
      if (q > p + 0.05) {
        const s = patch(at, p, q, y + 0.02 + c.r() * 0.03, top - 0.02 - c.r() * 0.03)
        const t = c.r()
        if (t < 0.75) tones[t < 0.3 ? 0 : t < 0.5 ? 1 : 2].push(s)
        seams.push([...s, s[0]])
      }
      u += w
    }
  }
  many(c, tones[0], '#3a2a1a', 0.13)
  many(c, tones[1], '#ffffff', 0.16)
  many(c, tones[2], '#a8643a', 0.14)
  strokes(c, seams, '#3a2c1e', Math.max(0.4, 0.01 * k), 0.3)
}

/** A panel between timbers, its bricks laid in a pattern of their own. */
function panel(c: Ctx, at: At, a: number, b: number, y0: number, y1: number, k: number, mortar: string): void {
  const what = Math.floor(c.r() * 4)
  const step = k > 30 ? 0.13 : 0.24
  const lines: Pt[][] = []
  const m = (a + b) / 2
  const half = (b - a) / 2
  if (what === 0)
    for (let y = y0 - half; y < y1; y += step) {
      // Chevrons, cut off at the panel's edges.
      const side = (s: number): Pt[] | null => {
        const [lo, hi] = [clamp((y0 - y) / half, 0, 1), clamp((y1 - y) / half, 0, 1)]
        return hi > lo ? [at(m + s * half * (1 - lo), y + half * lo), at(m + s * half * (1 - hi), y + half * hi)] : null
      }
      for (const s of [side(-1), side(1)]) if (s) lines.push(s)
    }
  else if (what === 1)
    for (let d = step / 2; d < Math.min(half, (y1 - y0) / 2); d += step) lines.push([...patch(at, a + d, b - d, y0 + d, y1 - d), at(a + d, y0 + d)])
  else if (what === 2)
    for (let y = y0 - (b - a); y < y1; y += step * 1.2) {
      const [lo, hi] = [clamp((y0 - y) / (b - a), 0, 1), clamp((y1 - y) / (b - a), 0, 1)]
      if (hi > lo) lines.push([at(between(a, b, lo), between(y, y + b - a, lo)), at(between(a, b, hi), between(y, y + b - a, hi))])
    }
  else
    for (let y = y0 + step; y < y1; y += step) lines.push([at(a, y), at(b, y)])
  strokes(c, lines, mortar, Math.max(0.6, 0.032 * k), 0.85)
}

/** Creeper up a wall from the ground, with leaves that thin out toward the top. */
function creeper(c: Ctx, at: At, u: number, top: number, wide: number, z: number, keep: Span[]): void {
  // Nothing has had time to grow up a new wall.
  if (c.wreck?.work && c.wreck.work !== 'repairs') return
  const greens = ['#4e7a34', '#6a9440', '#3c6430'].map((g) => tint(c, g, z))
  const leaves: Pt[][][] = [[], [], []]
  for (let i = 0; i < 150; i++) {
    const t = c.r() ** 1.3
    const [v, y] = [u + (c.r() - 0.5) * wide * (1.15 - t * 0.6) + Math.sin(t * 5) * 0.25, 0.1 + t * top]
    const s = 0.07 + c.r() * 0.08
    if (keep.some(([p, q]) => v > p - 0.1 && v < q + 0.1)) continue
    leaves[i % 3].push([at(v - s, y, 0.1), at(v, y - s, 0.1), at(v + s, y, 0.1), at(v, y + s, 0.1)])
  }
  leaves.forEach((l, i) => many(c, l, greens[i], 0.95))
}

// ---------------------------------------------------------------- windows and doors

interface Lights {
  /** Lamps are lit inside, in some of the rooms. */
  lit: boolean
  q: CardWealth
}

export const glassOf = (c: Ctx, on: boolean, z: number): string => tint(c, on ? '#ffcf6a' : c.time === 'night' ? '#20283c' : c.time === 'dusk' ? '#3a4258' : '#566a80', z)

/** The outline of a round-headed opening. */
export const arch = (at: At, a: number, b: number, y0: number, y1: number, out = 0): Pt[] => {
  const [m, r] = [(a + b) / 2, (b - a) / 2]
  return [at(a, y0, out), ...Array.from({ length: 9 }, (_, i) => at(m - Math.cos((i / 8) * Math.PI) * r, y1 - r + Math.sin((i / 8) * Math.PI) * r, out)), at(b, y0, out)]
}

function windowOf(c: Ctx, at: At, kind: WallKind, u: number, y0: number, wide: number, high: number, z: number, beam: string, { lit, q }: Lights, mine?: FarWindow): void {
  const sw = inkW(c, z)
  const k = K(c, z)
  const chance = c.r() < (q === 'poor' ? 0.3 : 0.6)
  const on = mine?.asked ? (mine.lit ?? lit) : chance && lit
  const flowers = c.r()
  const [a, b, y1] = [u - wide / 2, u + wide / 2, y0 + high]
  const rect = (p: number, r: number, v0: number, v1: number, col: string, out = 0.03, w = 0.5): void => poly(c, patch(at, p, r, v0, v1, out), col, z, { sw: sw * w, wobble: 0.3 })
  const glass = glassOf(c, on, z)
  const bars = (cols: number, rows: number, ink: string, w: number): void => {
    const lines: Pt[][] = []
    for (let i = 1; i < cols; i++) lines.push([at(between(a, b, i / cols), y0, 0.05), at(between(a, b, i / cols), y1, 0.05)])
    for (let i = 1; i < rows; i++) lines.push([at(a, between(y0, y1, i / rows), 0.05), at(b, between(y0, y1, i / rows), 0.05)])
    strokes(c, lines, ink, Math.max(0.6, w * k))
  }
  if (kind === 'brick') {
    const white = tint(c, q === 'poor' ? '#cfc8b8' : '#f2efe6', z)
    const stone = tint(c, '#cdb996', z)
    poly(c, [at(a - 0.1, y1 + 0.07, 0.03), at(b + 0.1, y1 + 0.07, 0.03), at(b + 0.18, y1 + 0.32, 0.03), at(a - 0.18, y1 + 0.32, 0.03)], stone, z, { sw: sw * 0.5 })
    rect(a - 0.08, b + 0.08, y0 - 0.07, y1 + 0.07, white)
    rect(a, b, y0, y1, glass)
    bars(3, 4, white, 0.022)
    strokes(c, [[at(a, (y0 + y1) / 2, 0.05), at(b, (y0 + y1) / 2, 0.05)]], white, Math.max(0.8, 0.05 * k))
    rect(a - 0.14, b + 0.14, y0 - 0.16, y0 - 0.06, stone, 0.1)
  } else if (kind === 'townhouse') {
    rect(a - 0.11, b + 0.11, y0 - 0.1, y1 + 0.1, tint(c, '#a89478', z))
    const wood = tint(c, '#a0632f', z)
    rect(a, b, y0, y1, wood, 0.04)
    rect(a + 0.06, b - 0.06, y0 + 0.06, y1 - 0.06, glass, 0.04)
    bars(2, 1, wood, 0.06)
    strokes(c, [[at(a, between(y0, y1, 0.66), 0.05), at(b, between(y0, y1, 0.66), 0.05)]], wood, Math.max(0.8, 0.06 * k))
    if (q !== 'poor' && flowers < 0.6 && !c.snow && (!c.wreck?.work || c.wreck.work === 'repairs')) {
      const blooms = ['#c8456a', '#d86a8a', '#c43a34', '#8a5aa8'].map((x) => tint(c, x, z))
      many(c, Array.from({ length: 12 }, (_, i) => {
        const [v, y, s] = [a + (i / 11) * wide, y0 - 0.02 + c.r() * 0.14, 0.1]
        return [at(v - s, y, 0.2), at(v, y - s, 0.2), at(v + s, y, 0.2), at(v, y + s, 0.2)]
      }), tint(c, '#5a803c', z), 1)
      for (let i = 0; i < 9; i++) {
        const [x, y] = at(a + (i / 8) * wide, y0 + 0.04 + c.r() * 0.14, 0.22)
        raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.055 * k)}" fill="${blooms[Math.floor(flowers * 40 + (i % 2)) % 4]}"/>`)
      }
      rect(a - 0.12, b + 0.12, y0 - 0.26, y0 - 0.05, tint(c, '#7a4a28', z), 0.22)
    }
  } else if (kind === 'patterned') {
    rect(a - 0.1, b + 0.1, y0 - 0.1, y1 + 0.1, beam, 0.03)
    rect(a, b, y0, y1, on ? glass : mix(glass, '#26384a', 0.35))
    const lead: Pt[][] = []
    const n = k > 26 ? 4 : 2
    for (let i = 0; i < n * 2; i++) {
      // Small panes set corner to corner in lead.
      const t = (i + 0.5) / n
      const [p, r] = [Math.max(0, t - 1), Math.min(1, t)]
      lead.push([at(between(a, b, p), between(y0, y1, t - p), 0.05), at(between(a, b, r), between(y0, y1, t - r), 0.05)], [at(between(b, a, p), between(y0, y1, t - p), 0.05), at(between(b, a, r), between(y0, y1, t - r), 0.05)])
    }
    strokes(c, lead, tint(c, '#8a8f94', z), Math.max(0.5, 0.012 * k))
    strokes(c, [[at(u, y0, 0.05), at(u, y1, 0.05)]], beam, Math.max(0.8, 0.05 * k))
  } else {
    const pale = tint(c, '#dcc7a2', z)
    poly(c, arch(at, a - 0.16, b + 0.16, y0 - 0.02, y1 + 0.16, 0.02), pale, z, { sw: sw * 0.5 })
    poly(c, arch(at, a, b, y0, y1, 0.02), glass, z, { sw: sw * 0.6 })
    bars(2, 1, tint(c, '#4a3a2c', z), 0.035)
    strokes(c, [[at(a, y0 + high * 0.45, 0.03), at(b, y0 + high * 0.45, 0.03)]], tint(c, '#4a3a2c', z), Math.max(0.6, 0.03 * k))
    rect(a - 0.2, b + 0.2, y0 - 0.14, y0, pale, 0.08)
  }
  if (on) {
    const [x, y] = at(u, (y0 + y1) / 2)
    light(c, x, y, 1.8 * k, 0.5)
  }
  gapIn(c, at, a, b, y0, y1, z, false)
}
/** Tell a damaged house where one of its openings is. */
function gapIn(c: Ctx, at: At, a: number, b: number, y0: number, y1: number, z: number, door: boolean): void {
  if (!c.wreck) return
  const [l, r] = at(a, y0)[0] <= at(b, y0)[0] ? [a, b] : [b, a]
  c.wreck.openings.push({ q: [at(l, y0, 0.07), at(r, y0, 0.07), at(r, y1, 0.07), at(l, y1, 0.07)], door, z })
}

function doorOf(c: Ctx, at: At, kind: WallKind, a: number, z: number, beam: string, q: CardWealth): void {
  const sw = inkW(c, z)
  const b = a + DOOR_W
  const roll = Math.floor(c.r() * 3)
  const rect = (p: number, r: number, v0: number, v1: number, col: string, out = 0.05, w = 0.5): void => poly(c, patch(at, p, r, v0, v1, out), col, z, { sw: sw * w, wobble: 0.3 })
  const planks = (col: string): void => {
    for (let i = 1; i < 4; i++) line(c, [at(a + i * 0.275, 0, 0.06), at(a + i * 0.275, 2, 0.06)], z, { sw: sw * 0.4, ink: shade(col, 0.55) })
  }
  if (kind === 'brick') {
    const white = tint(c, q === 'poor' ? '#cfc8b8' : '#f2efe6', z)
    const col = tint(c, ['#8fb0a0', '#3e5a78', '#7a2e2a'][roll], z)
    rect(a - 0.14, b + 0.14, 0, 2.36, white, 0.04, 0.7)
    rect(a, b, 0, 2.12, col, 0.05, 0.7)
    for (const [p, r] of [[0.14, 0.5], [0.6, 0.96]] as const) for (const [v0, v1] of [[0.22, 0.82], [0.95, 1.25]] as const) rect(a + p, a + r, v0, v1, shade(col, 0.88), 0.06, 0.4)
    rect(a + 0.14, b - 0.14, 1.36, 1.98, glassOf(c, false, z), 0.06, 0.5)
    strokes(c, [[at(a + 0.14, 1.36, 0.07), at(b - 0.14, 1.98, 0.07)], [at(b - 0.14, 1.36, 0.07), at(a + 0.14, 1.98, 0.07)]], white, Math.max(0.6, 0.02 * K(c, z)))
    // A flat hood on its two brackets.
    rect(a - 0.28, b + 0.28, 2.36, 2.56, white, 0.32, 0.7)
  } else if (kind === 'stone') {
    const col = tint(c, ['#6a4830', '#5a5a44', '#54403a'][roll], z)
    poly(c, arch(at, a - 0.14, b + 0.14, 0, 2.42, 0.03), tint(c, '#dcc7a2', z), z, { sw: sw * 0.6 })
    poly(c, arch(at, a, b, 0, 2.24, 0.04), col, z, { sw: sw * 0.7 })
    planks(col)
    for (const y of [0.45, 1.5]) line(c, [at(a + 0.04, y, 0.07), at(a + 0.75, y, 0.07)], z, { sw: sw * 1.2, ink: '#1e1a18' })
  } else {
    const col = tint(c, kind === 'townhouse' ? ['#8e5a32', '#7c4a2c', '#663c26'][roll] : '#5c4634', z)
    rect(a - 0.14, b + 0.14, 0, 2.3, kind === 'townhouse' ? tint(c, '#7a4526', z) : beam, 0.04, 0.6)
    rect(a, b, 0, 2.14, col, 0.05, 0.7)
    if (kind === 'townhouse') {
      rect(a + 0.16, b - 0.16, 0.18, 0.78, shade(col, 0.86), 0.06, 0.4)
      rect(a + 0.16, b - 0.16, 0.95, 1.96, glassOf(c, c.time === 'night' || c.time === 'dusk', z), 0.06, 0.5)
      strokes(c, [[at((a + b) / 2, 0.95, 0.07), at((a + b) / 2, 1.96, 0.07)], [at(a + 0.16, 1.3, 0.07), at(b - 0.16, 1.3, 0.07)], [at(a + 0.16, 1.64, 0.07), at(b - 0.16, 1.64, 0.07)]], col, Math.max(0.7, 0.04 * K(c, z)))
    } else planks(col)
  }
  gapIn(c, at, a, b, 0.02, 2.14, z, true)
}

// ---------------------------------------------------------------- a whole wall

interface Wall extends Lights {
  at: At
  u: Span
  h: number
  /** How high a gable stands on top of it. */
  gable?: number
  z: number
  /** Pixels to the metre, for the width of lines. */
  door?: number
  /** Its ground-floor windows. */
  windows: FarWindow[]
  /** What hangs in front of its upper windows. */
  busy: Span[]
}

/** Windows stand well apart: one to every two or three metres. */
const bayCount = (length: number): number => Math.max(2, Math.round(length / 2.7))
/** The middles of the ground-floor windows of a house that faces us: both sides of the door, in line with those above. */
export function groundWindows(kind: CardHouses, x0: number, x1: number, door: boolean): number[] {
  const w = x1 - x0
  const m = (x0 + x1) / 2
  if (kind === 'timber') return door && w > 4.5 ? [m - w * 0.32, m + w * 0.32] : []
  const bays = bayCount(w)
  return Array.from({ length: bays }, (_, i) => x0 + ((i + 0.5) * w) / bays).filter((u) => (!door || Math.abs(u - m) > 1.35) && u - x0 > 0.75 && x1 - u > 0.75)
}

/** How far out the wall is at the top. */
export const overhang = (kind: WallKind, h: number): number => WAYS[kind].jetty * storeys(kind, h).slice(1).length
function storeys(kind: WallKind, h: number): Span[] {
  const floors = h > 8.6 ? [GROUND, 5.9] : [GROUND]
  return [0, ...floors].map((y, i, all): Span => [y, all[i + 1] ?? h])
}

export function wall(c: Ctx, kind: WallKind, w: Wall, wallCol: string): void {
  const { at, z, h, q } = w
  const [u0, u1] = w.u
  const L = u1 - u0
  const k = K(c, z)
  const sw = inkW(c, z)
  const face = tint(c, q === 'poor' ? mix(wallCol, '#6e6252', 0.28) : wallCol, z)
  const stone = tint(c, kind === 'patterned' ? '#b3a288' : '#c4b090', z)
  const beam = tint(c, kind === 'townhouse' ? ['#6e2f2c', '#7c3a30', '#5c3a26', '#4c4038'][Math.floor(c.r() * 4)] : '#7a7066', z)
  const jetty = WAYS[kind].jetty
  const framed = kind === 'townhouse' || kind === 'patterned'
  const bays = bayCount(L)
  const bay = L / bays
  /** Timbers stand twice as close as windows. */
  const frames = bays * 2
  const gap = L / frames
  const post = (at2: At, u: number, y0: number, y1: number, half = 0.08): void => poly(c, patch(at2, clamp(u - half, u0, u1), clamp(u + half, u0, u1), y0, y1, 0.02), beam, z, { sw: sw * 0.45, wobble: 0.4 })
  const beamLine = (at2: At, p: [number, number], r: [number, number]): void => line(c, [at2(p[0], p[1], 0.02), at2(r[0], r[1], 0.02)], z, { sw: Math.max(1, 0.13 * k), ink: beam })
  const levels = storeys(kind, h)
  levels.forEach(([y0, y1], i) => {
    const out = jetty * i
    const here: At = (u, y, o = 0) => at(u, y, out + o)
    if (i && jetty) {
      // The storey above stands out over this one: beam ends under it, and its shadow.
      flat(c, [at(u0, y0, out - jetty), at(u1, y0, out - jetty), at(u1, y0, out), at(u0, y0, out)], shade(beam, 0.55))
      flat(c, patch((u, y) => at(u, y, out - jetty), u0, u1, y0 - 0.6, y0), '#000', ' opacity="0.24"')
    }
    const low = i === 0
    poly(c, patch(here, u0, u1, y0, y1), low && kind === 'patterned' ? stone : face, z, { sw, wobble: 0.5 })
    if (kind === 'brick') bricks(c, here, [u0, u1], [y0, y1], k)
    else if (kind === 'stone' || (low && kind === 'patterned')) rubble(c, here, [u0, u1], [y0, y1], k)
    if (low && (kind === 'townhouse' || kind === 'brick')) {
      poly(c, patch(here, u0, u1, 0, 0.5, 0.03), tint(c, '#a89c88', z), z, { sw: sw * 0.5 })
      rubble(c, (u, y) => here(u, y, 0.03), [u0, u1], [0, 0.5], k)
    }
    if (low || !framed) return
    const sill = y0 + 0.95
    if (kind === 'patterned') for (let n = 0; n < frames; n++) for (const [v0, v1] of [[y0 + 0.2, sill - 0.05], [sill + 0.1, y1 - 0.12]] as const) panel(c, here, u0 + n * gap + 0.08, u0 + (n + 1) * gap - 0.08, v0, v1, k, tint(c, '#efe0c0', z))
    for (let n = 0; n <= frames; n++) post(here, u0 + n * gap, y0, y1, n % 2 ? 0.055 : 0.08)
    for (const y of [y0, sill - 0.06, y1 - 0.18]) poly(c, patch(here, u0, u1, y, y + (y === y0 ? 0.24 : 0.15), 0.03), beam, z, { sw: sw * 0.45, wobble: 0.4 })
    // Struts at the corners, or crosses under the windows.
    for (let n = 0; n < frames; n++) {
      const [p, r] = [u0 + n * gap + 0.06, u0 + (n + 1) * gap - 0.06]
      const roll = c.r()
      if (kind === 'patterned' ? roll < 0.55 : roll < 0.3) {
        beamLine(here, [p, y0 + 0.2], [r, sill])
        beamLine(here, [r, y0 + 0.2], [p, sill])
      } else if (n === 0) beamLine(here, [r, y0 + 0.2], [p, sill + (kind === 'patterned' ? 1 : 0)])
      else if (n === frames - 1) beamLine(here, [p, y0 + 0.2], [r, sill + (kind === 'patterned' ? 1 : 0)])
    }
  })
  const top = levels.length - 1
  const upper: At = (u, y, o = 0) => at(u, y, jetty * top + o)
  const first = at(u0, 0)[0] <= at(u1, 0)[0]
  c.wreck?.faces.push({ at: (u, y) => at(first ? u0 + u : u1 - u, y, jetty * Math.max(0, levels.findIndex(([, y1]) => y <= y1 + 0.01)) + 0.04), long: L, high: h, z, stone: wallCol })
  if (w.gable) {
    const peak = h + w.gable
    const m = (u0 + u1) / 2
    poly(c, [upper(u0, h), upper(u1, h), upper(m, peak)], face, z, { sw, wobble: 0.5 })
    const width = (y: number): number => (L / 2) * (1 - (y - h) / w.gable!)
    if (framed) {
      for (const t of [0.02, 0.42]) {
        const y = h + w.gable * t
        poly(c, patch(upper, m - width(y), m + width(y), y, y + 0.16, 0.03), beam, z, { sw: sw * 0.45 })
      }
      for (const s of [-0.5, 0, 0.5]) post(upper, m + s * L * 0.5, h, h + w.gable * (s ? 0.48 : 0.86))
      beamLine(upper, [m - L * 0.25, h + 0.1], [m, h + w.gable * 0.42])
      beamLine(upper, [m + L * 0.25, h + 0.1], [m, h + w.gable * 0.42])
    } else {
      const lines: Pt[][] = []
      for (let y = h + 0.3; y < peak - 0.3; y += 0.3) lines.push([upper(m - width(y), y), upper(m + width(y), y)])
      strokes(c, lines, kind === 'brick' ? '#f0dcc4' : '#3a2c1e', Math.max(0.4, 0.014 * k), 0.3)
    }
    if (w.gable > 1.6) windowOf(c, upper, kind, m, h + w.gable * 0.14, 0.62, Math.min(0.85, w.gable * 0.28), z, beam, { ...w, q: 'poor' })
  }
  // Dressed stones up both corners.
  if (kind === 'brick' || kind === 'stone')
    for (let y = 0.5, n = 0; y < h - 0.2; y += 0.42, n++) {
      const long = n % 2 ? 0.55 : 0.32
      const col = kind === 'brick' ? tint(c, '#d8c7a4', z) : tint(c, shade(wallCol, 1.18), z)
      for (const [p, r] of [[u0, u0 + long], [u1 - long, u1]]) poly(c, patch(at, p, r, y, Math.min(h, y + 0.4), 0.02), col, z, { sw: sw * 0.35, wobble: 0.3 })
    }
  levels.forEach(([y0], i) => {
    if (!i) return
    const here: At = (u, y, o = 0) => at(u, y, jetty * i + o)
    const [wide, high] = { brick: [0.95, 1.35], townhouse: [0.95, 1.2], patterned: [Math.min(1.05, bay * 0.62), 1.15], stone: [0.68, 1.15] }[kind]
    for (let n = 0; n < bays; n++) {
      const u = u0 + (n + 0.5) * bay
      if (w.busy.some(([p, r]) => u - wide / 2 - 0.15 < r && u + wide / 2 + 0.15 > p)) continue
      if (kind === 'stone' && c.r() < 0.25) continue
      windowOf(c, here, kind, u, y0 + 1, wide, high, z, beam, w)
    }
  })
  for (const m of w.windows) windowOf(c, at, kind, m.u, 1.05, kind === 'stone' ? 0.72 : WINDOW_W, 1.2, z, beam, w, m)
  if (w.door !== undefined) doorOf(c, at, kind, w.door, z, beam, q)
  const green = c.r()
  if ((kind === 'brick' || kind === 'townhouse') && q !== 'poor' && !c.snow && green < 0.4) {
    const u = green < 0.2 ? u0 + 0.35 : u1 - 0.35
    creeper(c, at, u, kind === 'brick' ? h * 0.8 : GROUND - 0.2, 1.5, z, [...w.windows.map((m): Span => [m.u - 0.6, m.u + 0.6]), ...(w.door === undefined ? [] : [[w.door - 0.2, w.door + DOOR_W + 0.2] as Span])])
  }
}

/** A window the GM asked for in the side of a street, made the way the house's own are. */
export function hungWindow(c: Ctx, kind: WallKind, X: number, sign: number, [a, b]: Span, q: CardWealth, lamps: boolean, lit?: boolean): void {
  const u = (a + b) / 2
  windowOf(c, (v, y, out = 0) => P(c, X - sign * out, y, v), kind, u, 1.05, kind === 'stone' ? 0.72 : WINDOW_W, 1.2, u, tint(c, '#7a7066', u), { lit: lamps || c.time === 'night' || c.time === 'dusk', q }, { u, asked: true, ...(lit === undefined ? {} : { lit }) })
}

// ---------------------------------------------------------------- houses along a street

export function regionalSide(c: Ctx, X: number, plan: HousePlan, kind: WallKind, q: CardWealth, lamps: boolean, busy: Span[]): void {
  const { sign, z0, z1, h, door, window } = plan
  const z = (z0 + z1) / 2
  const sw = inkW(c, z)
  const at: At = (u, y, out = 0) => P(c, X - sign * out, y, u)
  const roof = tint(c, c.snow ? mix(plan.roof, '#f4f4f8', 0.75) : plan.roof, z)
  const [slope, most] = WAYS[kind].pitch
  const out = overhang(kind, h)
  const L = z1 - z0
  const gabled = c.r() < { brick: 0, townhouse: 0.6, patterned: 0.5, stone: 0.3 }[kind]
  const rise = Math.min(most, (gabled ? L : 5.6) * slope)
  const lights = { lit: c.time === 'night' || c.time === 'dusk' || lamps, q }
  const zm = z
  if (gabled) {
    // Its gable to the street: the near slope of the roof shows above a lower neighbour.
    const far = X + sign * 6
    const slopeOf: [Pt, Pt, Pt, Pt] = [at(z0 - 0.2, h - 0.15, out + 0.35), P(c, far, h - 0.15, z0 - 0.2), P(c, far, h + rise, zm), at(zm, h + rise, out + 0.35)]
    const foot = c.endBare ? 0 : 2
    poly(c, [at(z0, foot), at(z0, h, out), P(c, far, h, z0), P(c, far, foot, z0)], shade(tint(c, plan.wall, z), 0.72), z, { sw: sw * 0.8 })
    roofSlope(c, slopeOf, roof, z)
  } else houseEnd(c, { X, Xu: X - sign * out, sign, z0, h, rise, wall: kind === 'townhouse' ? mix(plan.roof, '#5a2a22', 0.35) : plan.wall, roof, beam: kind === 'patterned' ? '#7a7066' : undefined })
  wall(c, kind, { at, u: [z0, z1], h, ...(gabled ? { gable: rise } : {}), z, door, windows: window ? [{ u: window.at + WINDOW_W / 2 }] : [], busy, ...lights }, plan.wall)
  if (door !== undefined) doorstep(c, X, sign, door, q)
  if (gabled) {
    for (const [w, ink, up] of [[4, '#3e2a1a', 0], [2.6, plan.roof, 0.14]] as const)
      line(c, [at(z0 - 0.15, h - 0.2 + up, out + 0.1), at(zm, h + rise + up, out + 0.1), at(z1 + 0.15, h - 0.2 + up, out + 0.1)], z, { sw: sw * w, ink: up ? roof : tint(c, ink, z) })
    if (c.snow) line(c, [at(z0 - 0.15, h, out + 0.1), at(zm, h + rise + 0.25, out + 0.1), at(z1 + 0.15, h, out + 0.1)], z, { sw: sw * 2.4, ink: '#f2f4fa' })
  } else {
    poly(c, [at(z0, h - 0.15, out + 0.45), at(z0, h - 0.05, out), at(z1, h - 0.05, out), at(z1, h - 0.15, out + 0.45)], shade(roof, 0.5), z, { sw: sw * 0.6 })
    line(c, [at(z0, h - 0.1, out + 0.45), at(z1, h - 0.1, out + 0.45)], z, { sw: sw * (c.snow ? 4 : 2), ink: c.snow ? '#f2f4fa' : roof })
  }
  // One side of the street in shade by day.
  if ((c.time === 'day' || c.time === 'dawn') && sign === sunSide(c)) flat(c, [at(z0, 0), at(z0, GROUND), at(z0, GROUND, out), at(z0, h, out), at(z1, h, out), at(z1, GROUND, out), at(z1, GROUND), at(z1, 0)], '#000', ' opacity="0.17"')
}

// ---------------------------------------------------------------- houses that face us

export interface FacingHouse extends Lights {
  door: boolean
  turned: boolean
  deep: number
  flue?: (x: number, y: number, z: number) => void
  windows?: FarWindow[]
  busy?: Span[]
}

export function regionalFront(c: Ctx, x0: number, x1: number, z: number, h: number, kind: WallKind, wallCol: string, roofCol: string, o: FacingHouse): void {
  const w = x1 - x0
  const xm = (x0 + x1) / 2
  const sw = inkW(c, z)
  const d = o.deep
  const at: At = (u, y, out = 0) => P(c, u, y, z - out)
  const out = overhang(kind, h)
  const roof = tint(c, c.snow ? mix(roofCol, '#f4f4f8', 0.78) : roofCol, z)
  const [slope, most] = WAYS[kind].pitch
  const ridge = h + Math.min(most, w * slope)
  const seen = x1 < -0.3 ? x1 : x0 > 0.3 ? x0 : undefined
  /** The end wall we see, out over its foot as far as the storeys above stand out. */
  const endWall = (peak: Pt[]): void => poly(c, [P(c, seen!, 0, z), P(c, seen!, 0, z + d), P(c, seen!, h, z + d), ...peak, P(c, seen!, h, z - out), P(c, seen!, GROUND, z - out), P(c, seen!, GROUND, z)], end, z)
  const end = shade(tint(c, kind === 'patterned' ? '#a89c86' : wallCol, z), 0.8)
  const windows = o.windows ?? groundWindows(kind, x0, x1, o.door).map((u) => ({ u }))
  const face = (gable?: number): void => {
    wall(c, kind, { at, u: [x0, x1], h, ...(gable ? { gable } : {}), z, door: o.door ? xm - DOOR_W / 2 : undefined, windows, busy: o.busy ?? [], lit: o.lit, q: o.q }, wallCol)
    if (o.door) frontQuad(c, z - 0.3, xm - 0.85, xm + 0.85, 0, 0.15, tint(c, '#b4aa98', z), { sw: sw * 0.5 })
  }
  const stack = (x: number, y: number, zz: number, wide = 0.42): void => {
    o.flue?.(x, y + 1.2, zz + 0.3)
    const col = kind === 'brick' ? '#a05a42' : kind === 'townhouse' ? '#a8664c' : '#9c8c76'
    box(c, x - wide, x + wide, y - 1.4, y + 1.1, zz, zz + 0.6, col)
    box(c, x - wide - 0.08, x + wide + 0.08, y + 0.85, y + 1.02, zz - 0.06, zz + 0.66, shade(col, 0.85))
    if (c.snow) snowCap(c, P(c, x - wide, y + 1.1, zz), P(c, x + wide, y + 1.1, zz), 0.14 * K(c, z))
  }
  const chimney = c.r() * (o.flue ? 0.6 : 1)
  if (!o.turned) {
    const side = seen !== undefined && (seen === x1 ? 1 : -1)
    if (side) {
      endWall([])
      const s: [Pt, Pt, Pt, Pt] = [P(c, seen! + side * 0.3, h - 0.2, z - out - 0.2), P(c, seen! + side * 0.3, h - 0.2, z + d), P(c, xm, ridge + 0.1, z + d), P(c, xm, ridge + 0.1, z - out - 0.2)]
      if (chimney < 0.7) stack(xm + side * w * 0.12, ridge, z + d * 0.55)
      roofSlope(c, s, shade(roof, 0.92), z)
    } else o.flue?.(xm, ridge - 0.2, z + d * 0.6)
    face(ridge - h)
    line(c, [at(x0 - 0.35, h - 0.25, out), at(xm, ridge + 0.15, out), at(x1 + 0.35, h - 0.25, out)], z, { sw: sw * 3.4, ink: tint(c, kind === 'stone' ? '#8a7a64' : '#3e2a1a', z) })
    line(c, [at(x0 - 0.35, h - 0.1, out), at(xm, ridge + 0.32, out), at(x1 + 0.35, h - 0.1, out)], z, { sw: Math.max(2, 0.2 * K(c, z)), ink: roof })
    return
  }
  // The long side toward us. Patterned houses have their roofs drawn in at the ends.
  const drawn = kind === 'patterned' ? Math.min(w * 0.2, 1.9) : -0.15
  if (seen !== undefined) endWall(drawn > 0 ? [] : [P(c, seen, ridge, z + d / 2)])
  if (kind === 'brick') for (const s of [-1, 1]) stack(xm + s * (w / 2 - 0.5), ridge, z + d / 2)
  else if (kind === 'patterned') stack(xm + w * 0.16, ridge, z + d / 2, 0.62)
  else if (chimney < 0.7) stack(x0 + w * (0.2 + chimney * 0.8), ridge, z + d / 2)
  if (kind === 'brick') o.flue?.(xm + w / 2 - 0.5, ridge + 1.2, z + d / 2)
  face()
  const eave = z - out - 0.4
  const top: [Pt, Pt, Pt, Pt] = [P(c, x0 - 0.35, h - 0.2, eave), P(c, x1 + 0.35, h - 0.2, eave), P(c, x1 - drawn, ridge, z + d / 2), P(c, x0 + drawn, ridge, z + d / 2)]
  if (drawn > 0 && seen !== undefined) {
    const far = P(c, seen + (seen === x1 ? 0.35 : -0.35), h - 0.2, z + d + 0.3)
    // Under the eaves, then the sloping end of the roof.
    poly(c, [P(c, seen, h, z - out), seen === x1 ? top[1] : top[0], far, P(c, seen, h, z + d)], shade(end, 0.6), z)
    poly(c, [seen === x1 ? top[1] : top[0], far, seen === x1 ? top[2] : top[3]], shade(roof, 0.78), z)
  }
  roofSlope(c, top, roof, z, { wobble: o.q === 'poor' ? 2.5 : undefined })
  if (c.snow) snowCap(c, top[0], top[1], 0.16 * K(c, z))
  // Windows in the roof.
  const n = { brick: w > 5 ? 3 : 2, townhouse: Math.max(1, Math.floor(w / 3)), patterned: 1, stone: c.r() < 0.5 ? 1 : 0 }[kind]
  for (let i = 0; i < Math.min(n, 5); i++) dormer(c, kind, x0 + ((i + 0.5) * w) / n, between(h - 0.2, ridge, kind === 'patterned' ? 0.06 : 0.24), between(eave, z + d / 2, kind === 'patterned' ? 0.06 : 0.24), (ridge - h) / (z + d / 2 - eave), kind === 'patterned' ? wallCol : kind === 'brick' ? '#eee9dc' : kind === 'townhouse' ? '#9a6a42' : wallCol, roof, o)
}

/** A window with a little roof of its own, standing in the slope of a bigger one. */
export function dormer(c: Ctx, kind: WallKind, x: number, y: number, z: number, slope: number, col: string, roof: string, lights: Lights): void {
  const [half, high, peak] = { brick: [0.55, 0.95, 0], townhouse: [0.62, 1.15, 0.7], patterned: [0.85, 1.5, 1.1], stone: [0.55, 0.9, 0.55] }[kind]
  const at: At = (u, v, out = 0) => P(c, x + u, y + v, z - out)
  const sw = inkW(c, z)
  // How far back its roof runs before it meets the slope.
  const back = (v: number): number => z + v / slope
  const side = Math.sign(eyeOf(c)[0] - x) || 1
  poly(c, [at(side * half, 0), at(side * half, high), P(c, x + side * half, y + high, back(high))], shade(tint(c, col, z), 0.72), z, { sw: sw * 0.6 })
  poly(c, [...patch(at, -half, half, 0, high).slice(0, 3), ...(peak ? [at(0, high + peak)] : []), at(-half, high)], tint(c, col, z), z, { sw: sw * 0.8 })
  windowOf(c, at, kind, 0, 0.16, half * 1.15, high - 0.32, z, tint(c, '#7a7066', z), { ...lights, q: 'poor' })
  if (peak)
    for (const s of [-1, 1]) {
      const quad: Pt[] = [at(s * (half + 0.2), high - 0.18, 0.15), at(0, high + peak + 0.08, 0.15), P(c, x, y + high + peak + 0.08, back(high + peak)), P(c, x + s * (half + 0.2), y + high - 0.18, back(high))]
      if (s === side || Math.abs(eyeOf(c)[0] - x) < 1) flat(c, quad, shade(roof, 0.9))
      line(c, [quad[0], quad[1]], z, { sw: Math.max(1.4, 0.13 * K(c, z)), ink: shade(roof, 0.72) })
    }
  else poly(c, [at(-half - 0.12, high, 0.15), at(half + 0.12, high, 0.15), P(c, x + half + 0.12, y + high + 0.12, back(high + 0.12)), P(c, x - half - 0.12, y + high + 0.12, back(high + 0.12))], shade(roof, 0.86), z, { sw: sw * 0.7 })
  if (c.snow) snowCap(c, at(-half, high + (peak ? peak * 0.2 : 0.05), 0.15), at(half, high + (peak ? peak * 0.2 : 0.05), 0.15), 0.08 * K(c, z))
}

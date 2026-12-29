import { parseCell } from './grid'
import type { Shape } from './scene'
import type { SideName } from './raise'

/**
 * Doors and windows in the walls of a battlemap: what kinds there are, what each lets through, and how it is built.
 * The flat map (mapDraw.ts) paints the parts from above, the raised one (raise.ts) stands the same parts up, so the
 * two never differ.
 */

export type Side = 'n' | 'e' | 's' | 'w'
export type P = [number, number]
export type DoorSh = Extract<Shape, { type: 'door' }>
export type WindowSh = Extract<Shape, { type: 'window' }>
export type Opening = DoorSh | WindowSh

/** What can come through. */
export interface Lets {
  /** People see through it. */
  see: boolean
  light: boolean
  /** Arrows, spells and blasts. */
  shoot: boolean
  walk: boolean
}

interface Kind {
  about: string
  /** Squares wide, unless the map says otherwise. */
  span: number
  shut: Lets
  /** Can't be opened or closed at all. */
  fixed?: boolean
  /** Cover for whoever stands behind it while it is shut and shots pass it. */
  cover?: 'half' | 'three-quarters'
  /** What it sounds like when it opens and when it shuts (sfx names). */
  sounds?: [open: string, shut: string]
  /** What it is seen to do, when that isn't swinging open and closing. */
  moves?: [open: string, shut: string]
}
const lets = (see: boolean, light: boolean, shoot: boolean, walk: boolean): Lets => ({ see, light, shoot, walk })
const NOTHING = lets(false, false, false, false)
const BARS = lets(true, true, true, false)
const ALL = lets(true, true, true, true)

export const DOOR_STYLES = ['wood', 'double', 'iron', 'grand', 'gate', 'barred', 'portcullis', 'stone', 'curtain'] as const
export type DoorStyle = (typeof DOOR_STYLES)[number]
export const DOORS: Record<DoorStyle, Kind> = {
  wood: { about: 'a wooden door', span: 1, shut: NOTHING },
  double: { about: 'double doors', span: 2, shut: NOTHING, moves: ['swing open', 'close'] },
  iron: { about: 'an iron door', span: 1, shut: NOTHING, sounds: ['gate-open', 'gate-close'] },
  grand: { about: 'grand doors', span: 2, shut: NOTHING, sounds: ['gate-open', 'gate-close'], moves: ['swing open', 'close'] },
  gate: { about: 'a heavy timber gate', span: 2, shut: NOTHING, sounds: ['gate-open', 'gate-close'] },
  barred: { about: 'a barred door', span: 1, shut: BARS, cover: 'three-quarters', sounds: ['gate-open', 'gate-close'] },
  portcullis: { about: 'a portcullis', span: 2, shut: BARS, cover: 'three-quarters', sounds: ['portcullis', 'portcullis'], moves: ['rises', 'comes down'] },
  stone: { about: 'a stone door', span: 1, shut: NOTHING, sounds: ['stone-slide', 'stone-slide'], moves: ['grinds open', 'grinds shut'] },
  curtain: { about: 'a curtain', span: 1, shut: lets(false, false, false, true), sounds: ['curtain', 'curtain'], moves: ['is drawn back', 'is drawn shut'] }
}

export const WINDOW_STYLES = ['shutters', 'glass', 'leaded', 'stained', 'bars', 'slit'] as const
export type WindowStyle = (typeof WINDOW_STYLES)[number]
export const WINDOWS: Record<WindowStyle, Kind> = {
  shutters: { about: 'a shuttered window', span: 1, shut: NOTHING },
  glass: { about: 'a glass window', span: 1, shut: lets(true, true, false, false) },
  leaded: { about: 'a leaded window', span: 1, shut: lets(true, true, false, false) },
  stained: { about: 'a stained glass window', span: 1, shut: lets(false, true, false, false), fixed: true },
  bars: { about: 'a barred window', span: 1, shut: BARS, fixed: true, cover: 'three-quarters' },
  slit: { about: 'an arrow slit', span: 1, shut: BARS, fixed: true, cover: 'three-quarters' }
}

export const TRAPDOOR_STYLES = ['wood', 'iron', 'grate', 'stone'] as const
export type TrapdoorStyle = (typeof TRAPDOOR_STYLES)[number]
export type TrapdoorSh = Extract<Shape, { type: 'object' }> & { what: 'trapdoor' }
export const TRAPDOORS: Record<TrapdoorStyle, Kind> = {
  wood: { about: 'a trapdoor', span: 1, shut: NOTHING },
  iron: { about: 'an iron trapdoor', span: 1, shut: NOTHING, sounds: ['gate-open', 'gate-close'] },
  grate: { about: 'an iron grate', span: 1, shut: BARS, sounds: ['gate-open', 'gate-close'] },
  stone: { about: 'a stone slab', span: 1, shut: NOTHING, sounds: ['stone-slide', 'stone-slide'], moves: ['grinds aside', 'grinds shut'] }
}

/** Anything that opens and shuts: a door, a window or a trapdoor. */
export type Way = Opening | TrapdoorSh

export const isOpening = (sh: Shape): sh is Opening => sh.type === 'door' || sh.type === 'window'
export const isTrapdoor = (sh: Shape): sh is TrapdoorSh => sh.type === 'object' && sh.what === 'trapdoor'
export const kindOf = (o: Way): Kind => (o.type === 'door' ? DOORS[o.style ?? 'wood'] : o.type === 'window' ? WINDOWS[o.style ?? 'glass'] : TRAPDOORS[o.style ?? 'wood'])
export const spanOf = (o: Opening): number => o.span ?? kindOf(o).span
/** Does it stand open (broken counts)? */
export const isOpen = (o: Way): boolean => !!o.broken || (!!o.open && !kindOf(o).fixed)
export const letsThrough = (o: Way): Lets => (isOpen(o) ? ALL : kindOf(o).shut)
/** Can someone open or shut it at all? */
export const canMove = (o: Way): boolean => !o.broken && !kindOf(o).fixed
/** The cover it gives whoever is behind it: bars and slits a lot, the sill of an open window some. */
export const coverOf = (o: Opening): 'half' | 'three-quarters' | undefined => (isOpen(o) ? (o.type === 'window' ? 'half' : undefined) : kindOf(o).cover)
/** Is there glass in it? */
export const isGlass = (o: Way): boolean => o.type === 'window' && ['glass', 'leaded', 'stained'].includes(o.style ?? 'glass')

/** What to call it: "door", "iron door", "shuttered window". */
export const nameOf = (o: Way): string => (o.type === 'door' && (o.style ?? 'wood') === 'wood' ? 'door' : kindOf(o).about.replace(/^an? /, ''))
/** What it is seen to do: "swings open". */
export const motion = (o: Way, open: boolean): string => kindOf(o).moves?.[open ? 0 : 1] ?? (open ? 'swings open' : 'closes')
/** Its sound (an sfx name) as it opens, shuts or breaks. */
export const openingSound = (o: Way, does: 'open' | 'shut' | 'break'): string =>
  does === 'break' ? (isGlass(o) ? 'glass-break' : 'punch') : (kindOf(o).sounds?.[does === 'open' ? 0 : 1] ?? (does === 'open' ? 'door-open' : 'door-close'))

/** From along the wall and out of it to the map: u runs along the edge from its first square, v out of that square. */
export function frame(o: { cell: string; side: Side }): (u: number, v: number) => P {
  const c = parseCell(o.cell)
  if (o.side === 'n') return (u, v) => [c.col + u, c.row - v]
  if (o.side === 's') return (u, v) => [c.col + u, c.row + 1 + v]
  if (o.side === 'w') return (u, v) => [c.col - v, c.row + u]
  return (u, v) => [c.col + 1 + v, c.row + u]
}

/** One solid part: its outline from above, how high it starts and ends (squares), and what it is made of. */
export interface Part {
  p: P[]
  z: [number, number]
  side: SideName
  color: number
  ink?: number
}
/** Something only painted on: a line, or a filled patch. */
export interface Mark {
  p: P[]
  color: number
  width?: number
  alpha?: number
}
export interface Built {
  /** The floor in the doorway, under everything. */
  ground: Mark[]
  parts: Part[]
  marks: Mark[]
}

/** Part of the edge at each end that stays wall. */
export const JAMB = 0.1
const SILL = 0.5
const TOP = 1
const WOOD = 0x7a5230
const IRON = 0x5d6673
const DARK = 0x2b2d33
const GOLD = 0xd0a84a
const hex = (s: string | undefined, or: number): number => (s && /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : or)
/** Stained glass, pane by pane. */
export const PANES = [0xb8323a, 0x2f62b8, 0xe0a83a, 0x2f8f5a, 0x7a3f9c]

export function build(o: Opening): Built {
  const at = frame(o)
  const n = spanOf(o)
  const parts: Part[] = []
  const marks: Mark[] = []
  const ground: Mark[] = []
  const box = (u0: number, u1: number, v0: number, v1: number): P[] => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
  const part = (p: P[], z0: number, z1: number, side: SideName, color: number, ink?: number): void => void parts.push({ p, z: [z0, z1], side, color, ...(ink !== undefined ? { ink } : {}) })
  const [a, b] = [JAMB, n - JAMB]
  const mid = n / 2

  if (o.type === 'window') {
    const style = o.style ?? 'glass'
    const open = isOpen(o)
    if (style === 'slit') {
      // Wall that narrows to a slit on the outside.
      for (const s of [-1, 1]) {
        const u = (k: number): number => mid + s * k
        part([at(u(mid - JAMB), -0.13), at(u(0.24), -0.13), at(u(0.07), 0.13), at(u(mid - JAMB), 0.13)], 0, 1.25, 'stone', 0x77777c)
      }
      marks.push({ p: [at(mid - 0.24, -0.13), at(mid + 0.24, -0.13), at(mid + 0.07, 0.13), at(mid - 0.07, 0.13)], color: 0x101216 })
      return { ground, parts, marks }
    }
    const stone = style === 'bars' || style === 'stained'
    part(box(a, b, -0.13, 0.13), 0, SILL, stone ? 'stone' : 'boards', stone ? 0x8b8b90 : 0x8a6238)
    if (o.broken) {
      // What is left in the frame, and what fell inside.
      const bits: [number, number, number][] = [[0.12, -0.24, 0.05], [0.3, -0.36, 0.07], [0.47, -0.2, 0.04], [0.6, -0.42, 0.06], [0.74, -0.26, 0.07], [0.88, -0.34, 0.045]]
      const c = isGlass(o) ? 0x9fd0e6 : style === 'bars' ? 0x3b3e45 : hex(o.color, 0x4f6b4a)
      for (let i = 0; i < n; i++)
        for (const [j, [u, v, r]] of bits.entries()) ground.push({ p: [at(i + u - r, v), at(i + u + r * 0.3, v - r), at(i + u + r, v + r * 0.6)], color: style === 'stained' ? PANES[j % PANES.length] : c })
      for (const u of [a, b - 0.09]) part(box(u, u + 0.09, -0.04, 0.04), SILL, style === 'bars' ? 0.7 : 1, style === 'bars' ? 'iron' : 'boards', style === 'bars' ? 0x23262c : 0x5b3c20)
      return { ground, parts, marks }
    }
    if (style === 'bars') {
      const k = Math.round((b - a) / 0.16)
      for (let i = 1; i < k; i++) {
        const u = a + ((b - a) * i) / k
        part(box(u - 0.028, u + 0.028, -0.028, 0.028), SILL, 1.2, 'iron', 0x23262c)
      }
      marks.push({ p: box(a, b, -0.05, 0.05), color: 0x3b3e45 })
      return { ground, parts, marks }
    }
    const wood = style === 'stained' ? 0x35363c : 0x5b3c20
    if (style === 'shutters') {
      const c = hex(o.color, 0x4f6b4a)
      const half = (b - a) / 2
      if (open) {
        // Folded back flat against the wall outside.
        part(box(a - half * 0.9, a, 0.13, 0.2), 0.42, 1.1, 'boards', c)
        part(box(b, b + half * 0.9, 0.13, 0.2), 0.42, 1.1, 'boards', c)
        marks.push({ p: box(a, b, -0.07, 0.07), color: 0xc9b48c, alpha: 0.6 })
      } else {
        part(box(a, mid - 0.012, 0.03, 0.13), SILL, 1.1, 'boards', c)
        part(box(mid + 0.012, b, 0.03, 0.13), SILL, 1.1, 'boards', c)
      }
      return { ground, parts, marks }
    }
    const glass = 0x9fd0e6
    if (open) {
      // Two casements swung out.
      const L = (b - a) / 2
      for (const [u, s] of [[a, 1], [b, -1]]) {
        const q = [at(u, 0.1), at(u + s * 0.06, 0.1), at(u + s * 0.2, 0.1 + L), at(u + s * 0.14, 0.1 + L)]
        part(q, SILL, 1.12, 'glass', wood)
        marks.push({ p: [at(u + s * 0.04, 0.14), at(u + s * 0.16, 0.06 + L)], color: glass, width: 0.035 })
      }
      marks.push({ p: box(a, b, -0.07, 0.07), color: 0xc9b48c, alpha: 0.6 })
      return { ground, parts, marks }
    }
    part(box(a, b, -0.05, 0.05), SILL, 1.12, style === 'stained' ? 'stained' : 'glass', wood)
    const k = style === 'glass' ? 2 * n : Math.round((b - a) / (style === 'stained' ? 0.16 : 0.13))
    for (let i = 0; i < k; i++) {
      const [u0, u1] = [a + ((b - a) * i) / k + 0.012, a + ((b - a) * (i + 1)) / k - 0.012]
      marks.push({ p: box(u0, u1, -0.032, 0.032), color: style === 'stained' ? PANES[i % PANES.length] : style === 'leaded' && i % 2 ? 0x7db6cf : glass })
    }
    return { ground, parts, marks }
  }

  const style = o.style ?? 'wood'
  const open = isOpen(o)
  // The threshold: bare stone or worn boards where the wall would be.
  if (letsThrough(o).walk || style === 'portcullis' || style === 'barred') {
    const wooden = style === 'wood' || style === 'double' || style === 'gate' || style === 'curtain'
    ground.push({ p: box(0.04, n - 0.04, -0.13, 0.13), color: wooden ? 0x6e4f30 : 0x6b6b70 }, { p: [at(0.1, 0.12), at(n - 0.1, 0.12)], color: 0x1a140e, width: 0.02, alpha: 0.6 }, { p: [at(0.1, -0.12), at(n - 0.1, -0.12)], color: 0x1a140e, width: 0.02, alpha: 0.6 })
  }
  const post = (u: number, w: number, d: number, z: number, side: SideName, c: number): void => part(box(u - w / 2, u + w / 2, -d, d), 0, z, side, c)

  /** A leaf from its hinge: shut along the wall, or swung into its own square. */
  const leaf = (hinge: number, s: 1 | -1, L: number, T: number, side: SideName, c: number, z = TOP, deco?: (q: (l: number, t: number) => P) => void): void => {
    const q = open ? (l: number, t: number): P => at(hinge + s * (t + T / 2 + 0.03), -l) : (l: number, t: number): P => at(hinge + s * l, t)
    part([q(0, -T / 2), q(L, -T / 2), q(L, T / 2), q(0, T / 2)], 0, z, side, c)
    deco?.(q)
  }
  const strap = (q: (l: number, t: number) => P, l: number, T: number, w: number, color: number): void => void marks.push({ p: [q(l - w / 2, -T / 2), q(l + w / 2, -T / 2), q(l + w / 2, T / 2), q(l - w / 2, T / 2)], color })
  const seam = (q: (l: number, t: number) => P, L: number, color: number): void => void marks.push({ p: [q(0.03, 0), q(L - 0.03, 0)], color, width: 0.018, alpha: 0.8 })
  const knob = (q: (l: number, t: number) => P, l: number, t: number, color = GOLD, r = 0.035): void => {
    marks.push({ p: Array.from({ length: 10 }, (_, i) => { const [x, y] = q(l, t); return [x + Math.cos((i / 10) * 6.283) * r, y + Math.sin((i / 10) * 6.283) * r] as P }), color })
  }
  /** One leaf, or a pair that meet in the middle. */
  const pair = (two: boolean, f: (hinge: number, s: 1 | -1, L: number) => void): void => {
    if (!two) return f(a, 1, b - a)
    f(a, 1, mid - a - 0.01)
    f(b, -1, mid - a - 0.01)
  }

  if (o.broken) {
    // Only the posts still stand; the rest lies in the doorway.
    const metal = style === 'iron' || style === 'barred' || style === 'portcullis'
    const c = metal ? IRON : style === 'stone' ? 0x8f8b84 : hex(o.fill, style === 'curtain' ? 0x7c2436 : WOOD)
    for (const u of [0.05, n - 0.05]) post(u, 0.13, 0.14, 1.08, metal ? 'iron' : 'stone', metal ? 0x3a3e46 : 0x55555c)
    for (let i = 0; i < n * 6; i++) {
      const [u, v, l, t] = [0.16 + ((i * 0.37) % 1) * (n - 0.32), -0.42 + ((i * 0.61) % 1) * 0.7, 0.1 + ((i * 0.23) % 1) * 0.14, i * 1.7]
      const [dx, dy] = [Math.cos(t) * l, Math.sin(t) * l]
      ground.push({ p: [at(u - dx - dy * 0.2, v - dy + dx * 0.2), at(u + dx - dy * 0.2, v + dy + dx * 0.2), at(u + dx + dy * 0.2, v + dy - dx * 0.2), at(u - dx + dy * 0.2, v - dy - dx * 0.2)], color: i % 2 ? c : 0x3a2a1a })
    }
    return { ground, parts, marks }
  }

  switch (style) {
    case 'wood':
    case 'double': {
      const c = hex(o.fill, WOOD)
      const T = open ? 0.13 : 0.2
      for (const u of [0.05, n - 0.05]) post(u, 0.13, 0.14, 1.08, 'stone', 0x55555c)
      pair(style === 'double' || n > 1, (h, s, L) => leaf(h, s, L, T, 'boards', c, TOP, (q) => {
        seam(q, L, 0x4a301a)
        for (const k of [0.25, 0.68]) strap(q, L * k, T, 0.05, DARK)
        knob(q, L * 0.88, 0)
      }))
      break
    }
    case 'iron': {
      const T = open ? 0.13 : 0.2
      for (const u of [0.05, n - 0.05]) post(u, 0.13, 0.15, 1.1, 'iron', 0x3a3e46)
      pair(n > 1, (h, s, L) => leaf(h, s, L, T, 'iron', IRON, TOP, (q) => {
        for (const k of [0.12, 0.5, 0.88]) strap(q, L * k, T, 0.06, 0x454c57)
        for (let l = 0.06; l < L; l += 0.125) for (const t of [-T * 0.3, T * 0.3]) knob(q, l, t, 0xa9b3c0, 0.014)
      }))
      break
    }
    case 'grand': {
      const T = open ? 0.17 : 0.24
      const c = hex(o.fill, 0x6b2b22)
      for (const u of [0.02, n - 0.02]) {
        post(u, 0.3, 0.24, 1.25, 'stone', 0xa39a88)
        marks.push({ p: box(u - 0.09, u + 0.09, -0.16, 0.16), color: 0xc4b99f })
      }
      pair(true, (h, s, L) => leaf(h + s * 0.06, s, L - 0.06, T, 'boards', c, 1.15, (q) => {
        const M = L - 0.06
        marks.push({ p: [q(0.03, -T * 0.34), q(M - 0.03, -T * 0.34), q(M - 0.03, T * 0.34), q(0.03, T * 0.34), q(0.03, -T * 0.34)], color: GOLD, width: 0.022 })
        for (const k of [0.3, 0.62]) {
          const l = M * k
          marks.push({ p: [q(l - 0.07, 0), q(l, -T * 0.3), q(l + 0.07, 0), q(l, T * 0.3)], color: GOLD })
        }
        knob(q, M - 0.1, 0, 0xf0d080, 0.05)
      }))
      break
    }
    case 'gate': {
      const T = open ? 0.17 : 0.24
      for (const u of [0.05, n - 0.05]) post(u, 0.18, 0.18, 1.25, 'logs', 0x4b3019)
      pair(true, (h, s, L) => leaf(h, s, L, T, 'logs', 0x6a4826, 1.15, (q) => {
        for (let l = 0.14; l < L; l += 0.14) marks.push({ p: [q(l, -T / 2), q(l, T / 2)], color: 0x2a1a0e, width: 0.016 })
        for (const k of [0.2, 0.75]) strap(q, L * k, T, 0.07, DARK)
      }))
      if (!open) marks.push({ p: box(mid - 0.42, mid + 0.42, -0.1, -0.04), color: 0x8d6a40 })
      break
    }
    case 'barred': {
      for (const u of [0.05, n - 0.05]) post(u, 0.13, 0.12, 1.1, 'iron', 0x3a3e46)
      pair(n > 1, (h, s, L) => {
        const q = open ? (l: number, t: number): P => at(h + s * (t + 0.07), -l) : (l: number, t: number): P => at(h + s * l, t)
        const slab = (l0: number, l1: number, T: number, z0: number, z1: number, c: number): void => part([q(l0, -T), q(l1, -T), q(l1, T), q(l0, T)], z0, z1, 'iron', c)
        slab(0, L, 0.03, 0.04, 0.1, 0x3b3f47)
        const k = Math.round(L / 0.14)
        for (let i = 0; i <= k; i++) slab((L * i) / k - 0.026, (L * i) / k + 0.026, 0.03, 0, TOP, 0x6a7380)
        slab(L * 0.8 - 0.07, L * 0.8 + 0.07, 0.06, 0.4, 0.6, 0x8a8f98)
      })
      break
    }
    case 'portcullis': {
      for (const u of [0.02, n - 0.02]) post(u, 0.26, 0.2, 1.25, 'stone', 0x77777c)
      // The groove it drops into, always there on the floor.
      ground.push({ p: box(0.15, n - 0.15, -0.05, 0.05), color: 0x14151a, alpha: 0.85 })
      const k = Math.round((n - 0.3) / 0.2)
      for (let i = 0; i <= k; i++) {
        const u = 0.15 + ((n - 0.3) * i) / k
        if (open) ground.push({ p: box(u - 0.03, u + 0.03, -0.03, 0.03), color: 0x000000 })
        else part(box(u - 0.04, u + 0.04, -0.05, 0.05), 0, 1.2, 'iron', 0x59616d)
      }
      if (!open) for (const z of [0.3, 0.62, 0.94]) part(box(0.12, n - 0.12, -0.022, 0.022), z - 0.04, z, 'iron', 0x454b55)
      break
    }
    case 'stone': {
      for (const u of [0.05, n - 0.05]) post(u, 0.13, 0.16, 1.2, 'stone', 0x55555c)
      marks.push({ p: box(a, b, -0.09, 0.09), color: 0x1a1b1f, alpha: 0.7 })
      // It slides into the wall.
      part(open ? box(a, a + 0.14, -0.1, 0.1) : box(a, b, -0.11, 0.11), 0, 1.05, 'stone', 0x8f8b84)
      if (!open) {
        const [x, y] = at(mid, 0)
        marks.push({ p: Array.from({ length: 25 }, (_, i) => [x + Math.cos((i / 24) * 6.283) * 0.075, y + Math.sin((i / 24) * 6.283) * 0.075] as P), color: 0x4d4a46, width: 0.022 })
      }
      break
    }
    case 'curtain': {
      const c = hex(o.fill, 0x7c2436)
      for (const u of [0.05, n - 0.05]) post(u, 0.1, 0.1, 1.08, 'boards', 0x4b3019)
      const cloth = (u0: number, u1: number, folds: number, d: number): void => {
        const line = (off: number): P[] => Array.from({ length: folds * 6 + 1 }, (_, i) => at(u0 + ((u1 - u0) * i) / (folds * 6), Math.sin((i / 6) * Math.PI * 2) * d + off))
        part([...line(0.035), ...line(-0.035).reverse()], 0.03, TOP, 'cloth', c)
      }
      if (open) {
        cloth(a, a + 0.18, 2, 0.08)
        cloth(b - 0.18, b, 2, 0.08)
      } else cloth(a, b, Math.round((b - a) * 6), 0.05)
      break
    }
  }
  return { ground, parts, marks }
}

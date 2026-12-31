import type { Sky } from './cardSky'
import type { TimeOfDay, Works } from './places'

/**
 * Drawing kit for scene card pictures (2026-12-21 refined engine): a camera that turns metres into pixels, inked
 * shapes with a slight hand wobble, colour helpers and the light list. Every shape is my own.
 *
 * World coordinates are metres: X runs left to right (0 is straight ahead), Y is height above the ground, z is the
 * distance in front of the eye. The picture is CARD_W by CARD_H pixels.
 */

export const CARD_W = 1000
export const CARD_H = 400
export const INK = '#2c2014'

export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export const f = (n: number): string => (Math.round(n * 10) / 10).toString()
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** Blend two colours: t 0 is a, 1 is b. */
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a)
  const B = rgb(b)
  return `#${A.map((v, i) => clamp(Math.round(v + (B[i] - v) * t), 0, 255).toString(16).padStart(2, '0')).join('')}`
}
/** Darker (k < 1) or lighter (k > 1). */
export const shade = (c: string, k: number): string => (k < 1 ? mix(c, '#000000', 1 - k) : mix(c, '#ffffff', k - 1))

export type Pt = [number, number]

export interface Camera {
  kind: 'street' | 'room' | 'open'
  /** Focal length in pixels. */
  F: number
  /** The horizon line (eye level) in pixels from the top. */
  HZ: number
  /** Eye height in metres. */
  CH: number
}

export interface Light {
  x: number
  y: number
  /** Radius of the lit pool in pixels. */
  r: number
  /** 0..1 */
  s: number
  color: string
}

export interface Ctx {
  cam: Camera
  r: () => number
  time: TimeOfDay
  /** Colour far things fade toward. */
  haze: string
  /** How far (metres) until things are fully hazed. */
  hazeFar: number
  out: string[]
  lights: Light[]
  /** Unique suffix for SVG ids. */
  id: string
  /** The colours of the sky over it, overhead to the horizon, for whatever mirrors it. */
  sky: Sky
  /** Snow lies on everything out here. */
  snow?: boolean
  /** How shadows fall: long ones away from the light are drawn on their own, or there are none at all. */
  shadows?: 'long' | 'none'
  /** Metres here are those of a wall or a line that runs some other way: see `onto`. */
  on?: Turned
  /** Set when the picture will move: fires and smoke are listed here instead of painted. */
  moves?: Move[]
  /** How each of those would be painted if it stood still, by its place in `moves`. */
  stills?: string[]
  /** The building being drawn is a damaged one: its walls, windows and roofs tell where they are (cardDamage.ts). */
  wreck?: Wreck
  /** The house in front of this one in its row is not there yet: its end wall shows down to the ground. */
  endBare?: boolean
}

/** A damaged building as it is being drawn, and what its painters say of it. */
export interface Wreck {
  /** Its own random numbers, so that the house itself stays the house it was. */
  r: () => number
  /** Left as it was, with holes in it, or no more than its rafters. */
  roof: 'whole' | 'holes' | 'bare'
  /** The colour of its bared timber. */
  timber: string
  /** Windows and doors: the corners left below, right below, right above, left above. */
  openings: { q: [Pt, Pt, Pt, Pt]; door: boolean; z: number }[]
  /** Upright faces: a spot by metres along and up. */
  faces: { at: (u: number, v: number) => Pt; long: number; high: number; z: number; stone: string }[]
  /** Where fire comes out of the roof: a line on the picture, and pixels to the metre. */
  vents: { a: Pt; b: Pt; k: number }[]
  /** It is no wreck: builders are at it, and this is how far they have come (cardWorks.ts). */
  work?: Works
}

/** Something that moves in a living picture, in card pixels. */
export type Move =
  /** x, y is the middle of the flame's foot; `tilt` is how far that foot drops for each pixel to the right (a fireplace seen at a slant). */
  | { kind: 'flame'; x: number; y: number; w: number; h: number; col?: string; tilt?: number }
  /** Many flames that burn as one: [x, y, width, height] of each, from the middle of its foot. */
  | { kind: 'blaze'; licks: [number, number, number, number][]; col?: string }
  /** Sparks now and then over coals. */
  | { kind: 'coals'; x: number; y: number; w: number; h: number }
  /** Lightning: its line, and where it comes from the cloud and goes behind the land. */
  | { kind: 'bolt'; d: string; x: number; y0: number; y1: number }
  /** Rising along these puffs: [x, y, radius]. */
  | { kind: 'smoke'; puffs: [number, number, number][]; col: string }

/** Where a turned piece's own metres are: X along it from (x0, z0), at (X, z) in the scene, and which way it runs. */
export interface Turned {
  x0: number
  z0: number
  X: number
  z: number
  cs: number
  sn: number
}
/**
 * The same picture with its metres turned, so that whatever is drawn facing us at distance `z0` from x0 on comes out on the
 * upright face from `a` to `b` (both [X, z], left to right as that face is seen). z0 is how far off its middle is.
 */
export function onto(c: Ctx, a: readonly [number, number], b: readonly [number, number], x0 = 0): Ctx & { on: Turned } {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return { ...c, on: { x0, z0: Math.max(1, (a[1] + b[1]) / 2), X: a[0], z: a[1], cs: (b[0] - a[0]) / l, sn: (b[1] - a[1]) / l } }
}
/** A spot in the scene from a turned piece's own metres. */
export function outOf({ on }: Ctx, X: number, z: number): [number, number] {
  if (!on) return [X, z]
  const [u, w] = [X - on.x0, z - on.z0]
  return [on.X + u * on.cs - w * on.sn, on.z + u * on.sn + w * on.cs]
}
/** Where we stand, in a turned piece's own metres. */
export function eyeOf({ on }: Ctx): [number, number] {
  return on ? [on.x0 - on.X * on.cs - on.z * on.sn, on.z0 + on.X * on.sn - on.z * on.cs] : [0, 0]
}

export function P(c: Ctx, X: number, Y: number, z: number): Pt {
  if (c.on) [X, z] = outOf(c, X, z)
  const zz = Math.max(0.3, z)
  return [CARD_W / 2 + (X * c.cam.F) / zz, c.cam.HZ + ((c.cam.CH - Y) * c.cam.F) / zz]
}
/** Pixels per metre at distance z. */
export const K = (c: Ctx, z: number): number => c.cam.F / Math.max(0.3, z)
/** How hazed something at distance z is, 0..0.6. */
export const fade = (c: Ctx, z: number): number => clamp((z - 6) / c.hazeFar, 0, 0.6)
export const tint = (c: Ctx, col: string, z: number): string => mix(col, c.haze, fade(c, z))
/** Ink line width at distance z: thick in front, fine far off. */
export const inkW = (c: Ctx, z: number): number => clamp(2.4 * Math.sqrt(5 / Math.max(1, z)), 0.6, 2.6)
export const inkC = (c: Ctx, z: number): string => mix(INK, c.haze, fade(c, z) * 0.8)

function wob(c: Ctx, pts: Pt[], close: boolean, amount: number): string {
  const j = (): number => (c.r() - 0.5) * amount
  const p = pts.map(([x, y]) => [x + j(), y + j()])
  let d = `M${f(p[0][0])},${f(p[0][1])}`
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1]
    const [x1, y1] = p[i]
    d += ` Q${f((x0 + x1) / 2 + j())},${f((y0 + y1) / 2 + j())} ${f(x1)},${f(y1)}`
  }
  return close ? `${d} Z` : d
}

/** A filled, inked shape through screen points. */
export function poly(c: Ctx, pts: Pt[], fill: string, z: number, opts: { sw?: number; ink?: string; wobble?: number; extra?: string } = {}): void {
  const sw = opts.sw ?? inkW(c, z)
  const ink = opts.ink ?? inkC(c, z)
  const d = wob(c, pts, true, opts.wobble ?? Math.min(1.4, sw * 0.6))
  c.out.push(`<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"${opts.extra ?? ''}/>`)
}
/** A filled shape with no ink (far scenery, glows). */
export function flat(c: Ctx, pts: Pt[], fill: string, extra = ''): void {
  c.out.push(`<path d="M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z" fill="${fill}"${extra}/>`)
}
export function line(c: Ctx, pts: Pt[], z: number, opts: { sw?: number; ink?: string; extra?: string } = {}): void {
  const sw = opts.sw ?? inkW(c, z)
  c.out.push(`<path d="${wob(c, pts, false, Math.min(1, sw * 0.4))}" fill="none" stroke="${opts.ink ?? inkC(c, z)}" stroke-width="${f(sw)}" stroke-linecap="round"${opts.extra ?? ''}/>`)
}
export function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, z: number, opts: { sw?: number; ink?: string } = {}): void {
  const sw = opts.sw ?? inkW(c, z)
  c.out.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(Math.max(0.3, rx))}" ry="${f(Math.max(0.3, ry))}" fill="${fill}" stroke="${opts.ink ?? inkC(c, z)}" stroke-width="${f(sw)}"/>`)
}
export function raw(c: Ctx, s: string): void {
  c.out.push(s)
}
/** Something that moves: painted as it stands in a still picture, only noted in a moving one. */
export function moves(c: Ctx, m: Move, still: string): void {
  if (!c.moves) return raw(c, still)
  // Its place is marked, in case there are too many to move them all.
  if (c.stills) c.stills[c.moves.length] = still
  raw(c, markOf(c.moves.length))
  c.moves.push(m)
}
export const markOf = (i: number): string => `<!--moves ${i}-->`
/** A flame's picture with its foot at a slant; the flames still stand upright. */
export const tilted = (x: number, tilt: number, svg: string): string => (tilt ? `<g transform="matrix(1 ${tilt.toFixed(3)} 0 1 0 ${f(-tilt * x)})">${svg}</g>` : svg)
export function light(c: Ctx, x: number, y: number, r: number, s = 1, color = '#ffd27a'): void {
  c.lights.push({ x, y, r, s, color })
}

// ---------------------------------------------------------------- shapes in the world

/** A rectangle on a side wall (X fixed), between depths z0..z1 and heights y0..y1. */
export function sideQuad(c: Ctx, X: number, z0: number, z1: number, y0: number, y1: number, fill: string, opts: { sw?: number; ink?: string } = {}): void {
  poly(c, [P(c, X, y0, z0), P(c, X, y0, z1), P(c, X, y1, z1), P(c, X, y1, z0)], fill, z0, opts)
}
/** A rectangle facing the eye (z fixed). */
export function frontQuad(c: Ctx, z: number, x0: number, x1: number, y0: number, y1: number, fill: string, opts: { sw?: number; ink?: string } = {}): void {
  poly(c, [P(c, x0, y0, z), P(c, x1, y0, z), P(c, x1, y1, z), P(c, x0, y1, z)], fill, z, opts)
}
/** A flat rectangle at height Y (floors, rugs, table tops). */
export function flatQuad(c: Ctx, Y: number, x0: number, x1: number, z0: number, z1: number, fill: string, opts: { sw?: number; ink?: string } = {}): void {
  poly(c, [P(c, x0, Y, z0), P(c, x1, Y, z0), P(c, x1, Y, z1), P(c, x0, Y, z1)], fill, z0, opts)
}

/** A solid box: front face, the side that faces the middle, and the top when it is below eye level. */
export function box(c: Ctx, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: string, top?: string): void {
  const front = tint(c, col, z0)
  const [eye] = eyeOf(c)
  if (x1 < eye) sideQuad(c, x1, z0, z1, y0, y1, shade(tint(c, col, z0), 0.78))
  if (x0 > eye) sideQuad(c, x0, z0, z1, y0, y1, shade(tint(c, col, z0), 0.78))
  if (y1 < c.cam.CH) flatQuad(c, y1, x0, x1, z0, z1, tint(c, c.snow ? mix(top ?? col, '#f2f5fb', 0.88) : (top ?? shade(col, 1.12)), z0))
  else flatQuad(c, y0, x0, x1, z0, z1, shade(front, 0.6))
  frontQuad(c, z0, x0, x1, y0, y1, front)
}

/**
 * Draw something flat-on to the eye at (X, z), standing on height Y. `draw` gets a mapper from local metres
 * (u to the right, v up from the foot) to pixels, and the pixels per metre.
 */
export function billboard(c: Ctx, X: number, Y: number, z: number, draw: (m: (u: number, v: number) => Pt, k: number) => void): void {
  const [bx, by] = P(c, X, Y, z)
  const k = K(c, z)
  draw((u, v) => [bx + u * k, by - v * k], k)
}

/** A soft shadow on the ground under something. */
export function groundShadow(c: Ctx, X: number, z: number, w: number, o = 0.22): void {
  if (c.shadows === 'none') return
  if (c.shadows === 'long') w *= 0.4
  const [x, y] = P(c, X, 0, z)
  const k = K(c, z)
  raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((w * k) / 1.7)}" ry="${f(Math.max(0.6, w * k * 0.105))}" fill="url(#under${c.id})" opacity="${Math.min(1, o * 2.2).toFixed(2)}"/>`)
}

// ---------------------------------------------------------------- palettes

export const WALLS = ['#d8c09a', '#c9a77c', '#e2d2b0', '#b88e64', '#cdb48c', '#bfa07a']
export const ROOFS = ['#8a4a2a', '#6e5640', '#7a3e2a', '#5d4a3a', '#94522e']
export const CLOTHS = ['#b83a2a', '#2a5a8a', '#3a7a3a', '#c8902a', '#7a3a6a']
export const CROWD = ['#7a4a3a', '#4a5a6a', '#6a6a4a', '#5a3a5a', '#8a6a4a', '#3a4a3a', '#6a4a2a', '#7a7068', '#5a4a6a']

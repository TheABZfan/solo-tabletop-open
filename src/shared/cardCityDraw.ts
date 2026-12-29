import { P, flatQuad, light, mix, poly, shade, tint, type Ctx, type Pt } from './cardDraw'
import { FLAMES, flame, kit, type Kit } from './cardKit'
import type { Item, Setting } from './cardTypes'
import { hangingSign, ironArm, ware, wareOf } from './cardWares'

/** Draws what hangs on a city's houses and between them (listed in cardCity.ts): torches, shop fronts, signs, bunting, washing, overpasses. */

const IRON = '#3c3a3e'
const WOOD = '#7a5030'
const PI = Math.PI

/** How round a level circle at height Y looks from here: its height as a share of its width. */
export const lie = (c: Ctx, z: number, Y: number): number => Math.max(0.05, Math.abs(c.cam.CH - Y) / Math.max(1, z))
const dusky = (c: Ctx): boolean => c.time === 'night' || c.time === 'dusk'
/** The colour of a magic fire, or nothing for an ordinary one. */
const fireOf = (style = '', color2?: string): string | undefined => color2 ?? Object.entries(FLAMES).find(([n]) => style.toLowerCase().includes(n))?.[1]

export const arc = (u: number, v: number, ru: number, rv: number, a: number, b: number, n = 10): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [u + Math.cos(a + ((b - a) * i) / (n - 1)) * ru, v + Math.sin(a + ((b - a) * i) / (n - 1)) * rv])

export function drawCity(c: Ctx, it: Item, s: Setting): boolean {
  if (!it.p.part.match(/^(bunting|washing-line|overpass)$/)) return false
  strung(c, it, s)
  return true
}

// ---------------------------------------------------------------- pieces used by several

export function wheel(q: Kit, u: number, r: number, col: string, v = r): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI + 0.2
    q.beam([u + Math.cos(a) * r * 0.92, v + Math.sin(a) * r * 0.92], [u - Math.cos(a) * r * 0.92, v - Math.sin(a) * r * 0.92], 0.045, col, 0.4)
  }
  q.ln(arc(u, v, r, r, 0, 2 * PI, 22), '#2a1e16', 0.12)
  q.ln(arc(u, v, r, r, 0, 2 * PI, 22), col, 0.07)
  q.oval(u, v, r * 0.2, r * 0.2, col, 0.6)
}

/** Wood grain or planks across a surface. */
export const planks = (q: Kit, u0: number, u1: number, v0: number, v1: number, col: string, every = 0.25): void => {
  for (let u = u0 + every; u < u1 - 0.05; u += every) q.ln([[u, v0 + 0.02], [u, v1 - 0.02]], shade(col, 0.68), 0.014)
}
/** Courses of stone. */
export const courses = (q: Kit, u0: number, u1: number, v0: number, v1: number, col: string, high = 0.28): void => {
  for (let v = v0 + high, row = 0; v < v1 - 0.04; v += high, row++) {
    q.ln([[u0, v], [u1, v]], shade(col, 0.72), 0.014)
    for (let u = u0 + (row % 2 ? 0.2 : 0.42); u < u1 - 0.05; u += 0.46) q.ln([[u, v - high], [u, v]], shade(col, 0.76), 0.012)
  }
}

// ---------------------------------------------------------------- each thing

export function bird(q: Kit, face: number, col: string): void {
  q.shape([[-0.16 * face, 0.13], [-0.04 * face, 0.06], [0.08 * face, 0.08], [0.1 * face, 0.17], [0, 0.17]], col, 0.5)
  q.oval(0.1 * face, 0.19, 0.04, 0.04, col, 0.5)
  q.ln([[0.13 * face, 0.19], [0.17 * face, 0.18]], '#d8903a', 0.018)
  for (const u of [0, 0.04]) q.ln([[u * face, 0.07], [u * face, 0]], '#c87a4a', 0.012)
}

// ---------------------------------------------------------------- over the street

/** Bunting, washing and covered bridges: from house to house, from wall to wall in a room, between two poles in the open. */
function strung(c: Ctx, it: Item, s: Setting): void {
  const { p, z, X } = it
  if (p.part === 'overpass') return overpass(c, it, s)
  const poles = s.kind === 'open'
  const half = poles ? 2.5 : s.half
  const mid = poles ? X : 0
  const washing = p.part === 'washing-line'
  const top = s.kind === 'room' ? Math.min(s.ceil - 0.35, c.cam.CH + ((c.cam.HZ - 30) * z) / c.cam.F) : poles ? 2.5 : Math.min(washing ? 4.6 : 5.2, c.cam.CH + ((c.cam.HZ - 24) * z) / c.cam.F)
  const lines = washing || poles ? 1 : 2
  for (let n = lines - 1; n >= 0; n--) {
    const zz = z + n * 1.6
    const q = kit(c, mid, 0, zz)
    const y0 = top + (n ? 0.15 : 0)
    const sag = washing ? 0.12 : 0.16 * Math.sqrt(half) + 0.12
    const at = (t: number): Pt => [-half + 2 * half * t, y0 - sag * 4 * t * (1 - t)]
    if (poles) for (const u of [-half, half]) q.rect(u - 0.06, u + 0.06, 0, y0 + 0.12, WOOD, 0.7)
    q.ln(Array.from({ length: 13 }, (_, i) => at(i / 12)), '#4a3c2c', 0.025)
    if (washing) wash(c, q, at, half, p.color)
    else hung(c, q, at, half, p, n)
  }
}

function wash(c: Ctx, q: Kit, at: (t: number) => Pt, half: number, only?: string): void {
  const cols = only ? [only] : ['#e8e2d2', '#b8c4cc', '#c89a6a', '#a8b890', '#d8a8a0', '#e4d8b0', '#8a9ab0']
  const n = Math.max(4, Math.min(11, Math.round(half * 1.7)))
  for (let i = 0; i < n; i++) {
    const [u, v] = at(0.1 + (0.8 * (i + 0.5)) / n)
    const col = cols[Math.floor(c.r() * cols.length)]
    const b = q.sub(u, v, 1, (c.r() - 0.5) * 0.1)
    const kind = Math.floor(c.r() * 5)
    if (kind === 0) b.shape([[-0.1, 0], [0.1, 0], [0.34, -0.2], [0.27, -0.32], [0.16, -0.24], [0.18, -0.72], [-0.18, -0.72], [-0.16, -0.24], [-0.27, -0.32], [-0.34, -0.2]], col, 0.7)
    else if (kind === 1) b.shape([[-0.17, 0], [0.17, 0], [0.2, -0.78], [0.04, -0.78], [0, -0.28], [-0.04, -0.78], [-0.2, -0.78]], shade(col, 0.82), 0.7)
    else if (kind === 2)
      for (const s of [-0.1, 0.08]) b.shape([[s - 0.05, 0], [s + 0.05, 0], [s + 0.05, -0.24], [s + 0.14, -0.33], [s + 0.06, -0.38], [s - 0.05, -0.3]], col, 0.6)
    else {
      const w = Math.min(0.42, (half * 0.7) / n)
      b.shape([[-w, 0], [w, 0], [w, -0.62], [w * 0.35, -0.68], [-w * 0.3, -0.61], [-w, -0.67]], col, 0.7)
      b.ln([[-w * 0.3, -0.05], [-w * 0.34, -0.55]], shade(col, 0.84), 0.025)
    }
    for (const s of [-0.09, 0.09]) b.rect(s - 0.015, s + 0.015, -0.04, 0.05, '#a87c48', 0.3)
  }
}

function hung(c: Ctx, q: Kit, at: (t: number) => Pt, half: number, p: Item['p'], from: number): void {
  const said = (p.style ?? '').toLowerCase()
  const cols = p.color ? [p.color, p.color2 ?? '#efe2c4'] : ['#c83a2e', '#e8b83a', '#2f6aa8', '#3f8a4a', '#efe2c4']
  if (/lantern|lamp|light/.test(said)) {
    const lit = p.lit ?? c.time !== 'day'
    const n = Math.max(3, Math.min(9, Math.round(half * 1.3)))
    for (let i = 0; i < n; i++) {
      const [u, v] = at((i + 0.5) / n)
      const col = p.color ?? ['#e86a3a', '#f0b040', '#d84a5a', '#5aa8a0'][(i + from) % 4]
      q.ln([[u, v], [u, v - 0.14]], '#4a3c2c', 0.018)
      q.oval(u, v - 0.34, 0.17, 0.2, lit ? mix(col, '#ffe6a0', 0.3) : col, 0.7)
      for (const s of [-0.5, 0, 0.5]) q.ln([[u + s * 0.17, v - 0.17], [u + s * 0.23, v - 0.34], [u + s * 0.17, v - 0.51]], shade(col, 0.75), 0.012)
      for (const y of [-0.15, -0.53]) q.rect(u - 0.07, u + 0.07, v + y - 0.02, v + y + 0.02, '#3a2a20', 0.4)
      if (lit) light(c, ...q.m(u, v - 0.34), 1.7 * q.k, 0.55, p.color ? col : '#ffd27a')
    }
    return
  }
  if (/garland|leaf|leaves|flower|ivy|evergreen/.test(said)) {
    const n = Math.round(half * 9)
    for (let i = 0; i <= n; i++) {
      const [u, v] = at(i / n)
      q.oval(u, v - 0.03, 0.12, 0.085, shade('#5a8440', 0.8 + c.r() * 0.4), 0.3)
      if (i % 4 === 1) q.oval(u, v - 0.06, 0.055, 0.055, cols[Math.floor(i / 4 + from) % cols.length], 0.4)
    }
    return
  }
  const n = Math.max(6, Math.round(half * 2.6))
  for (let i = 0; i < n; i++) {
    const [[u0, v0], [u1, v1]] = [at((i + 0.08) / n), at((i + 0.92) / n)]
    q.shape([[u0, v0], [u1, v1], [(u0 + u1) / 2 + (c.r() - 0.5) * 0.06, (v0 + v1) / 2 - 0.42]], cols[(i + from) % cols.length], 0.6)
  }
}

/** Two houses joined over the street: a timbered bridge with windows, or a stone arch. */
function overpass(c: Ctx, it: Item, s: Setting): void {
  const { p, z } = it
  const half = s.half + 0.05
  const q = kit(c, 0, 0, z)
  const sw = q.sw(0.8)
  const lit = p.lit ?? dusky(c)
  if (/arch|stone|gate/.test((p.style ?? '').toLowerCase())) {
    const col = p.color ?? '#a59e90'
    const pier = Math.min(0.75, half * 0.17)
    const [spring, crown, top] = [2.7, 4.7, 5.9]
    const under = arc(0, spring, half - pier, crown - spring, 0, PI, 17)
    // Its thickness, seen from below.
    for (let i = 0; i < under.length - 1; i++) {
      const [a, b] = [under[i], under[i + 1]]
      poly(c, [P(c, a[0], a[1], z), P(c, b[0], b[1], z), P(c, b[0], b[1], z + 1.2), P(c, a[0], a[1], z + 1.2)], tint(c, shade(col, 0.5), z), z, { sw: 0.4, ink: tint(c, shade(col, 0.45), z) })
    }
    q.shape([[half, 0], [half, top], [-half, top], [-half, 0], [-half + pier, 0], ...arc(0, spring, half - pier, crown - spring, PI, 0, 17), [half - pier, 0]], col)
    for (let i = 0; i < 13; i++) {
      const [a, b] = [(i * PI) / 13, ((i + 1) * PI) / 13]
      const [r0, r1, v0, v1] = [half - pier, half - pier + 0.42, crown - spring, crown - spring + 0.42]
      q.shape([[Math.cos(a) * r0, spring + Math.sin(a) * v0], [Math.cos(b) * r0, spring + Math.sin(b) * v0], [Math.cos(b) * r1, spring + Math.sin(b) * v1], [Math.cos(a) * r1, spring + Math.sin(a) * v1]], shade(col, i % 2 ? 1.12 : 0.96), 0.6)
    }
    for (const v of [5.3, 5.6]) q.ln([[-half, v], [half, v]], shade(col, 0.74), 0.018)
    q.rect(-half, half, top - 0.05, top + 0.16, shade(col, 1.1), 0.8)
    q.snow(-half, half, top + 0.14, 0.14)
    return
  }
  const wall = p.color ?? s.look.fronts[0] ?? '#d8c09a'
  const roof = p.color2 ?? s.look.roofs[0] ?? '#6e5640'
  const beam = '#4a3020'
  const [y0, y1, y2] = [3.9, 6.3, 7.4]
  flatQuad(c, y0, -half, half, z, z + 2.4, tint(c, shade(beam, 0.55), z), { sw })
  for (let u = -half + 0.5; u < half; u += 0.8) poly(c, [P(c, u - 0.07, y0, z), P(c, u + 0.07, y0, z), P(c, u + 0.07, y0, z + 2.4), P(c, u - 0.07, y0, z + 2.4)], tint(c, beam, z), z, { sw: sw * 0.5 })
  q.rect(-half, half, y0, y1, wall)
  q.dark([[-half, y1 - 0.35], [half, y1 - 0.35], [half, y1], [-half, y1]], 0.2)
  const n = Math.max(3, Math.round(half * 0.9))
  for (let i = 0; i < n; i++) {
    const u = -half + ((i + 0.5) * 2 * half) / n
    q.rect(u - 0.38, u + 0.38, y0 + 0.92, y1 - 0.42, beam, 0.8)
    q.rect(u - 0.3, u + 0.3, y0 + 1, y1 - 0.5, lit ? '#ffcf6a' : '#364056', 0.6)
    q.ln([[u, y0 + 1], [u, y1 - 0.5]], beam, 0.045)
    q.ln([[u - 0.3, y0 + 1.45], [u + 0.3, y0 + 1.45]], beam, 0.035)
    if (lit) light(c, ...q.m(u, y0 + 1.4), 1.8 * q.k, 0.5)
  }
  for (let i = 0; i <= n; i++) q.rect(Math.max(-half, -half + (i * 2 * half) / n - 0.07), Math.min(half, -half + (i * 2 * half) / n + 0.07), y0, y1, beam, 0.6)
  for (let i = 0; i < n; i++) {
    const [a, b] = [-half + (i * 2 * half) / n, -half + ((i + 1) * 2 * half) / n]
    q.beam(i % 2 ? [a + 0.1, y0 + 0.1] : [a + 0.1, y0 + 0.82], i % 2 ? [b - 0.1, y0 + 0.82] : [b - 0.1, y0 + 0.1], 0.1, beam, 0.5)
  }
  for (const v of [y0, y0 + 0.86, y1 - 0.12]) q.rect(-half, half, v, v + 0.14, beam, 0.6)
  for (const s2 of [-1, 1]) q.shape([[s2 * half, y0 - 1.1], [s2 * half, y0], [s2 * (half - 1), y0], [s2 * (half - 0.25), y0 - 0.32]], beam, 0.7)
  poly(c, [P(c, -half, y1, z - 0.3), P(c, half, y1, z - 0.3), P(c, half, y2, z + 1.2), P(c, -half, y2, z + 1.2)], tint(c, c.snow ? mix(roof, '#f2f5fb', 0.85) : roof, z), z, { sw })
}

// ---------------------------------------------------------------- on a wall

type OnWall = (u: number, y: number, out: number) => Pt

/** A torch in its bracket, or a shop's wide window with its counter let down and the goods laid out. */
export function cityWall(c: Ctx, it: Item, s: Setting): boolean {
  const { p } = it
  if (p.part !== 'torch' && p.part !== 'shopfront') return false
  const back = it.on === 'back'
  const sign = back ? 0 : Math.sign(it.X)
  const [a, b] = it.span
  const mid = (a + b) / 2
  const at: OnWall = (u, y, out) => (back ? P(c, u, y, s.deep - 0.03 - out) : P(c, it.X - sign * out, y, u))
  const place = (u: number, y: number, out: number): Kit => (back ? kit(c, u, y, s.deep - 0.03 - out) : kit(c, it.X - sign * out, y, u))
  if (p.part === 'torch') {
    const y = s.kind === 'room' ? 1.75 : 1.9
    const q = place(mid, y, 0.24)
    // The plate and arm come straight out of the wall.
    const z = q.z
    const ink = tint(c, '#26211f', z)
    poly(c, [at(mid - 0.05, y - 0.12, 0), at(mid + 0.05, y - 0.12, 0), at(mid + 0.05, y + 0.2, 0), at(mid - 0.05, y + 0.2, 0)], ink, z, { sw: q.sw(0.6) })
    for (const [v, o] of [[0.1, 0.24], [-0.06, 0.18]] as const) poly(c, [at(mid, y + v, 0), at(mid, y + v + 0.035, 0), at(mid, y + v + 0.035, o), at(mid, y + v, o)], ink, z, { sw: q.sw(0.8), ink })
    const lean = back ? 0 : sign * 0.16
    const k = q.sub(0, 0, 1, lean)
    k.shape([[-0.025, -0.16], [0.025, -0.16], [0.045, 0.34], [-0.045, 0.34]], '#7a5030', 0.7)
    k.rect(-0.07, 0.07, 0.3, 0.42, '#3a2a22', 0.6)
    k.beam([-0.075, 0.1], [0.075, 0.1], 0.045, p.color ?? IRON, 0.6)
    const [u, v] = [-Math.sin(lean) * 0.4, Math.cos(lean) * 0.4]
    if (p.lit ?? (s.kind === 'room' || dusky(c) || s.end === 'gate')) flame(q, u, v, 0.23, 0.42, fireOf(p.style, p.color2), 1.25)
    return true
  }
  const z = back ? s.deep : mid
  const q = place(mid, 0, 0.02)
  const sw = q.sw(0.8)
  const paint = p.color ?? ['#5a2e24', '#2f4a3a', '#2e3f5a', '#6a4a2a', '#5a3a4e'][Math.floor(c.r() * 5)]
  const face = (u0: number, u1: number, y0: number, y1: number, out: number, col: string, thin = 1): void => poly(c, [at(u0, y0, out), at(u1, y0, out), at(u1, y1, out), at(u0, y1, out)], tint(c, col, z), z, { sw: sw * thin })
  const level = (u0: number, u1: number, y: number, o0: number, o1: number, col: string): void => poly(c, [at(u0, y, o0), at(u1, y, o0), at(u1, y, o1), at(u0, y, o1)], tint(c, col, z), z, { sw })
  const lit = p.lit ?? dusky(c)
  const room = s.kind === 'room'
  const [sill, head] = [0.88, 2.2]
  const goods = wareOf(p.style)
  face(a, b, room ? 0.5 : 0, sill, 0.03, paint)
  for (let i = 0; i < 4; i++) face(a + ((b - a) * (i + 0.14)) / 4, a + ((b - a) * (i + 0.86)) / 4, room ? 0.56 : 0.14, sill - 0.12, 0.04, shade(paint, 1.18), 0.5)
  face(a, b, sill, head + 0.32, 0.03, shade(paint, 0.8))
  face(a + 0.12, b - 0.12, sill, head, 0.04, lit ? '#e8a850' : '#2a221e')
  // Shelves of goods inside.
  face(a + 0.12, b - 0.12, 1.5, 1.55, 0.05, '#6a4a2c', 0.4)
  const n = 5
  for (let i = 0; i < n; i++) ware(place(a + 0.12 + ((i + 0.5) * (b - a - 0.24)) / n, 1.55, 0.06).sub(0, 0, 0.9), goods, i + 2)
  for (let i = 1; i < 4; i++) face(a + 0.12 + ((b - a - 0.24) * i) / 4 - 0.025, a + 0.12 + ((b - a - 0.24) * i) / 4 + 0.025, sill, head, 0.07, paint, 0.5)
  if (lit) light(c, ...at(mid, 1.5, 0.05), 2.3 * q.k, 0.6)
  // The counter on its two brackets, with the best of the goods.
  if (!room) {
    level(a + 0.05, b - 0.05, sill, 0, 0.55, '#9a6e42')
    poly(c, [at(a + 0.05, sill, 0.55), at(b - 0.05, sill, 0.55), at(b - 0.05, sill - 0.07, 0.55), at(a + 0.05, sill - 0.07, 0.55)], tint(c, '#7a5432', z), z, { sw })
    for (const u of [a + 0.3, b - 0.3]) poly(c, [at(u, sill - 0.07, 0.5), at(u, sill - 0.07, 0), at(u, sill - 0.5, 0)], tint(c, '#5a3a22', z), z, { sw: sw * 0.7 })
    const order = Array.from({ length: 6 }, (_, i) => i)
    if (!back) order.reverse()
    for (const i of order) ware(place(a + 0.25 + (i * (b - a - 0.5)) / 5, sill + 0.01, 0.34).sub(0, 0, 1.05), goods, i)
    // The shutter that closes it, propped open as a little roof.
    const cloth = p.color2 ?? shade(paint, 1.3)
    poly(c, [at(a, head + 0.3, 0.02), at(b, head + 0.3, 0.02), at(b, head + 0.06, 0.8), at(a, head + 0.06, 0.8)], tint(c, c.snow ? mix(cloth, '#f2f5fb', 0.8) : cloth, z), z, { sw })
    for (const t of [0.25, 0.5, 0.75]) poly(c, [at(a + (b - a) * t, head + 0.3, 0.02), at(a + (b - a) * t, head + 0.06, 0.8)], 'none', z, { sw: sw * 0.6, ink: tint(c, shade(cloth, 0.6), z) })
  }
  return true
}

/** A trade's sign on an iron arm out from a house front, flat on a room's wall or hung from a post of its own. */
export function tradeSign(c: Ctx, it: Item, s: Setting, name: string): void {
  const { p } = it
  const back = it.on === 'back'
  const o = { board: p.color, gold: p.color2, text: p.text }
  const mid = (it.span[0] + it.span[1]) / 2
  if (s.kind === 'room') return hangingSign(back ? kit(c, mid, 2.35, s.deep - 0.05) : kit(c, it.X - Math.sign(it.X) * 0.06, 2.35, mid), name, o)
  if (back) {
    // Facing us at the end of the street it stands flat over the door.
    return hangingSign(kit(c, mid, 2.85, s.deep - 0.35), name, { ...o, chains: true })
  }
  const sign = Math.sign(it.X)
  const z = mid
  const q = kit(c, it.X - sign * 0.78, 3.05, z)
  ironArm(q, sign * 0.78, -sign * 0.42, 1.06)
  hangingSign(q, name, { ...o, chains: true })
}

// ---------------------------------------------------------------- new looks for older parts

export const statueKind = (style = ''): string | null =>
  ([['rider', /rider|horse|mounted/], ['lion', /lion|beast|griffin|gryphon/], ['dragon', /dragon|wyrm/], ['obelisk', /obelisk|column|needle/], ['robed', /robe|saint|priest|goddess|god\b|angel|wizard|mage/], ['knight', /knight|warrior|hero|soldier|king/]] as [string, RegExp][]).find(([, re]) => re.test(style.toLowerCase()))?.[0] ?? null


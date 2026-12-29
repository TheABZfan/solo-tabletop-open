import { P, f, line, mix, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import type { EastKind } from './cardEast'
import { arched, brackets, leaves, lines, screen } from './cardEastDraw'
import { JADE } from './cardEastHomes'
import { kitAt, type Kit } from './cardKit'

/**
 * Rooms of the east (2026-12-27): paper screens and straw mats, red posts and lattices under painted beams, or rows of scalloped niches
 * over a chequered floor. Only the walls, floor, doors and windows are their own; what stands in the room is the same.
 */

type On = 'left' | 'right' | 'back'
interface Room {
  half: number
  deep: number
  ceil: number
  /** Halls of stone keep their stone colour; only small rooms have mats. */
  grand: boolean
}

/** A kit on a wall of the room: u runs along it, v up; its middle is at `at` (X on the back wall, z on the sides). */
export function wallKit(c: Ctx, s: Room, on: On, at: number): Kit {
  const z = on === 'back' ? s.deep : Math.max(1.6, at)
  const X = (on === 'left' ? -1 : 1) * s.half
  return kitAt(c, z, c.cam.F / z, (u, v) => (on === 'back' ? P(c, at + u, v, s.deep - 0.01) : P(c, X, v, Math.max(1.3, at + (on === 'left' ? u : -u)))), on === 'back' ? 1 : on === 'left' ? 0.88 : 0.93, on !== 'back')
}

/** The colour of the walls, before anything is drawn on them. */
export const roomWall = (land: EastKind): string => ({ chinese: '#d8c8a4', japanese: '#e2d8c0', indian: '#dcae80' })[land]
export const roomFloor = (land: EastKind, grand: boolean): string => (land === 'chinese' ? '#8a8880' : land === 'japanese' ? (grand ? '#7a5638' : '#b3a86c') : '#d6c6a8')

/** Panels along all three walls, but for where something hangs or stands (`busy`). */
export function eastWalls(c: Ctx, land: EastKind, s: Room, wall: string, busy: (on: On, a: number, b: number) => boolean): void {
  const C = s.ceil
  const each = land === 'japanese' ? 1.35 : land === 'chinese' ? 1.7 : 1.75
  const head = Math.min(2.45, C - 0.75)
  for (const on of ['left', 'right', 'back'] as const) {
    const [from, to] = on === 'back' ? [-s.half, s.half] : [1.45, s.deep]
    const n = Math.max(2, Math.round((to - from) / each))
    const w = (to - from) / n
    for (let i = 0; i < n; i++) {
      const at = to - (i + 0.5) * w
      const [k, h] = [wallKit(c, s, on, at), w / 2]
      const free = !busy(on, at - h, at + h)
      const slim = !free
      if (land === 'japanese') {
        k.rect(-h, h, head + 0.14, C, shade(wall, 1.04), 0.3)
        // A pierced board over the screens.
        if (C - head > 0.9) lines(k, Array.from({ length: 9 }, (_, j): Pt[] => [[-h + ((j + 0.5) * 2 * h) / 9, head + 0.25], [-h + ((j + 0.5) * 2 * h) / 9, Math.min(C - 0.2, head + 0.7)]]), '#7a5a3e', 0.035)
        if (free) {
          if ((i + (on === 'back' ? 1 : 0)) % 4 === 3) painted(k, h, head)
          else screen(k, -h + 0.05, h - 0.05, 0.02, head - 0.02, 'shoji', '#6e4e36', false, { paper: true, door: true })
        }
        k.rect(-h, h, head, head + 0.14, '#5e4230', 0.4)
      } else if (land === 'chinese') {
        const low = 0.95
        if (free) {
          k.rect(-h, h, 0, low, '#8a3428', 0.4)
          k.rect(-h + 0.2, h - 0.2, 0.18, low - 0.16, '#9c4030', 0.4)
          if (i % 2) screen(k, -h + 0.2, h - 0.2, low + 0.12, head, 'ice', '#7a2a22', false, { paper: true })
          else scroll(k, Math.min(0.42, h * 0.6), low + 0.15, head - 0.05)
        }
        k.rect(-h, h, head + 0.1, head + 0.3, JADE[1], 0.4)
        brackets(k, h, C, { beam: JADE[0], paint: ['#c8a040', JADE[1]], high: Math.min(0.7, C - head - 0.35), every: 0.85 })
      } else {
        k.rect(-h, h, 0, 0.42, '#b06a4a', 0.4)
        k.rect(-h, h, 0.42, 0.52, '#f0e2c4', 0.3)
        if (free) {
          arched(k, -h + 0.34, h - 0.34, 0.66, head - 0.05, { frame: '#f0e2c4', on: false, scallops: 7, inside: shade(wall, 0.76) })
          // A vase in every other niche.
          if (i % 2 === 0) {
            k.shape([[-0.11, 0.72], [0.11, 0.72], [0.2, 0.92], [0.17, 1.1], [0.07, 1.2], [0.1, 1.28], [-0.1, 1.28], [-0.07, 1.2], [-0.17, 1.1], [-0.2, 0.92]], ['#3f86a0', '#c09038', '#b04a3a'][i % 3], 0.5)
            k.ln([[-0.17, 1.0], [0.17, 1.0]], '#f0e2c4', 0.03)
          } else lines(k, [[[0, 0.8], [0, 1.5]], [[0, 1.05], [-0.18, 1.25]], [[0, 1.05], [0.18, 1.25]], [[0, 1.25], [-0.15, 1.42]], [[0, 1.25], [0.15, 1.42]]], shade('#5a7a4a', 0.95), 0.045)
        }
        k.rect(-h, h, head + 0.12, head + 0.24, '#f0e2c4', 0.3)
        const m = Math.round((2 * h) / 0.3)
        for (let j = 0; j < m; j++) k.shape(tooth(-h + ((j + 0.5) * 2 * h) / m, h / m, head + 0.24, 0.24), '#b06a4a', 0.3)
      }
      // The post at its far end, and one more nearest to us.
      if (!slim || !busy(on, at + h - 0.1, at + h + 0.1)) pillar(k, on === 'left' ? h : -h, C, land)
    }
    if (on === 'back') pillar(wallKit(c, s, on, s.half), 0, C, land)
  }
}
const tooth = (u: number, half: number, v: number, high: number): Pt[] => [[u - half, v], [u - half * 0.5, v + high * 0.7], [u, v + high], [u + half * 0.5, v + high * 0.7], [u + half, v]]
function pillar(k: Kit, u: number, C: number, land: EastKind): void {
  if (land === 'japanese') return k.rect(u - 0.075, u + 0.075, 0, C, '#5e4230', 0.6)
  if (land === 'chinese') {
    k.round(u - 0.14, u + 0.14, 0.14, C - 0.1, '#b03a2c', 0.7)
    return k.rect(u - 0.21, u + 0.21, 0, 0.16, '#b8b0a0', 0.5)
  }
  const stone = '#e8d4b0'
  k.round(u - 0.12, u + 0.12, 0.3, C - 0.3, stone, 0.6)
  k.rect(u - 0.22, u + 0.22, 0, 0.32, shade(stone, 0.94), 0.5)
  k.shape([[u - 0.12, C - 0.62], [u + 0.12, C - 0.62], [u + 0.32, C - 0.2], [u + 0.32, C], [u - 0.32, C], [u - 0.32, C - 0.2]], shade(stone, 0.97), 0.5)
}
/** A hanging picture of mountains, or of a branch in blossom. */
function scroll(k: Kit, half: number, v0: number, v1: number): void {
  const h = v1 - v0
  k.rect(-half, half, v0, v1, '#c8b88c', 0.5)
  k.rect(-half + 0.06, half - 0.06, v0 + 0.14, v1 - 0.14, '#f0e8d2', 0.3)
  const at = (u: number, t: number): Pt => [u * (half - 0.06), v0 + 0.14 + t * (h - 0.28)]
  if (k.c.r() < 0.5) {
    k.shape([at(-1, 0.2), at(-0.6, 0.62), at(-0.3, 0.4), at(0.15, 0.82), at(0.55, 0.45), at(1, 0.6), at(1, 0.2)], '#9fb0ac', 0.2)
    k.shape([at(-1, 0.06), at(-0.7, 0.32), at(-0.2, 0.16), at(0.3, 0.36), at(1, 0.12), at(1, 0.02), at(-1, 0.02)], '#5f7a72', 0.2)
  } else {
    lines(k, [[at(-0.8, 0.1), at(-0.3, 0.42), at(0.2, 0.5), at(0.75, 0.86)], [at(-0.3, 0.42), at(-0.45, 0.75)], [at(0.2, 0.5), at(0.65, 0.42)]], '#4a3a30', 0.04)
    for (const [u, t] of [[-0.45, 0.78], [-0.1, 0.5], [0.3, 0.62], [0.68, 0.44], [0.75, 0.86], [-0.5, 0.34]] as const) k.oval(...at(u, t), 0.055, 0.055, '#d8606a', 0.2)
  }
  for (const v of [v0, v1]) k.rect(-half - 0.06, half + 0.06, v - 0.035, v + 0.035, '#5a2e22', 0.4)
}
/** A sliding door with a painted pine on gold. */
function painted(k: Kit, h: number, head: number): void {
  k.rect(-h + 0.04, h - 0.04, 0.02, head - 0.02, '#3e2c22', 0.5)
  k.rect(-h + 0.1, h - 0.1, 0.08, head - 0.08, '#d6b45c', 0.3)
  k.ln([[-h * 0.5, 0.1], [-h * 0.3, head * 0.3], [h * 0.05, head * 0.45], [-h * 0.05, head * 0.66]], '#5a4030', 0.11)
  k.ln([[h * 0.05, head * 0.45], [h * 0.5, head * 0.55]], '#5a4030', 0.07)
  for (const [u, t, r] of [[-0.35, 0.72, 0.34], [0.2, 0.78, 0.3], [0.5, 0.6, 0.3], [-0.45, 0.42, 0.26]] as const) k.oval(h * u, head * t, h * r, head * 0.065, '#4a7a52', 0.3)
  k.oval(h * 0.7, head * 0.42, 0.05, 0.07, '#3e2c22', 0.3)
  k.dark([[-h + 0.1, 0.08], [h - 0.1, 0.08], [h - 0.1, 0.5], [-h + 0.1, 0.5]], 0.12, '#8a5a20')
}

/** Mats, tiles or a chequered floor. */
export function eastFloor(c: Ctx, land: EastKind, s: Room, col: string, near: number): void {
  const [H, D] = [s.half, s.deep]
  const quad = (x0: number, x1: number, z0: number, z1: number): Pt[] => [P(c, x0, 0, z0), P(c, x1, 0, z0), P(c, x1, 0, z1), P(c, x0, 0, z1)]
  const patch = (pts: Pt[], fill: string, o: number): void => raw(c, `<path d="M${pts.map((p) => p.map(f).join(',')).join(' L')} Z" fill="${fill}" opacity="${o.toFixed(3)}"/>`)
  if (land === 'japanese' && !s.grand) {
    // Two mats one way, then two the other.
    const edge = tint(c, '#3e5a44', 6)
    const n = Math.max(2, Math.round((2 * H) / 1.9))
    const m = (2 * H) / n
    const mat = (x0: number, x1: number, z0: number, z1: number, across: boolean): void => {
      ;[z0, z1] = [Math.max(near, z0), Math.min(D, z1)]
      if (z1 - z0 < 0.05) return
      patch(quad(x0, x1, z0, z1), across ? '#fff2b0' : '#5a5a20', 0.05 + c.r() * 0.08)
      const b = 0.055
      const bands = across ? [quad(x0, x1, z0, z0 + b), quad(x0, x1, z1 - b, z1)] : [quad(x0, x0 + b, z0, z1), quad(x1 - b, x1, z0, z1)]
      for (const q of bands) patch(q, edge, 0.9)
      line(c, [P(c, x0, 0, z0), P(c, x1, 0, z0)], z0, { sw: 0.7, ink: '#4a4426' })
      line(c, [P(c, x0, 0, z0), P(c, x0, 0, z1)], z0, { sw: 0.7, ink: '#4a4426' })
    }
    let row = 0
    for (let z = D; z > near; z -= m, row++)
      for (let i = 0; i < n; i++) {
        const x = -H + i * m
        if ((i + row) % 2) for (const j of [0, 1]) mat(x, x + m, z - m + (j * m) / 2, z - m + ((j + 1) * m) / 2, true)
        else for (const j of [0, 1]) mat(x + (j * m) / 2, x + ((j + 1) * m) / 2, z - m, z, false)
      }
    return
  }
  if (land === 'japanese') {
    // Long polished boards.
    for (let x = -H; x < H; x += 0.5) {
      patch(quad(x, Math.min(H, x + 0.5), near, D), c.r() < 0.5 ? '#000' : '#ffd9a0', c.r() * 0.12)
      line(c, [P(c, x, 0, near), P(c, x, 0, D)], 6, { sw: 0.8, ink: '#2e1c10' })
    }
    return
  }
  const size = land === 'chinese' ? 0.95 : 0.8
  const cols = Math.ceil((2 * H) / size)
  const dark = land === 'chinese' ? '#000' : '#8a4a34'
  for (let i = 0; i < cols; i++)
    for (let z = D, j = 0; z > near; z -= size, j++) {
      const [x0, x1] = [-H + i * size, Math.min(H, -H + (i + 1) * size)]
      const [z0, z1] = [Math.max(near, z - size), z]
      if (land === 'indian') {
        if ((i + j) % 2) patch(quad(x0, x1, z0, z1), dark, 0.5)
        else if (z < 9) {
          const [mx, mz, r] = [(x0 + x1) / 2, z - size / 2, size * 0.26]
          patch([P(c, mx - r, 0, mz), P(c, mx, 0, Math.max(near, mz - r)), P(c, mx + r, 0, mz), P(c, mx, 0, mz + r)], '#3f7a8a', 0.5)
        }
      } else patch(quad(x0, x1, z0, z1), c.r() < 0.5 ? dark : '#fff', 0.03 + c.r() * 0.09)
    }
  const ink = mix(col, '#1c140c', 0.55)
  for (let i = 1; i < cols; i++) line(c, [P(c, -H + i * size, 0, near), P(c, -H + i * size, 0, D)], 6, { sw: 0.7, ink })
  for (let z = D - size; z > near; z -= size) line(c, [P(c, -H, 0, z), P(c, H, 0, z)], z, { sw: 0.7, ink })
}

/** A window or a door of the land on a wall of the room or the front of a house; metres from the middle of its foot. */
export function eastWindow(k: Kit, land: EastKind, half: number, v0: number, v1: number, lit: boolean, glass: string): void {
  if (land === 'indian') {
    arched(k, -half, half, v0, v1, { frame: '#f0e2c4', on: lit, scallops: 7, inside: glass, net: '#e8d8b8' })
    return
  }
  const wood = land === 'chinese' ? '#8a2f26' : '#5e4230'
  k.rect(-half - 0.12, half + 0.12, v0 - 0.12, v1 + 0.12, wood, 0.7)
  screen(k, -half, half, v0, v1, land === 'chinese' ? 'ice' : 'shoji', wood, lit, { paper: true, ground: lit ? undefined : mix(glass, '#f4ead2', 0.45) })
}
export function eastDoor(k: Kit, land: EastKind, half: number, v0: number, v1: number, col?: string): void {
  if (land === 'indian') {
    k.rect(-half - 0.2, half + 0.2, 0, v1 + 0.45, '#f0e2c4', 0.6)
    return arched(k, -half, half, v0, v1 + 0.25, { frame: '#b06a4a', on: false, scallops: 7, door: col ?? '#6a3a26' })
  }
  if (land === 'chinese') {
    k.rect(-half - 0.14, half + 0.14, 0, v1 + 0.2, '#5a231c', 0.6)
    return leaves(k, -half, half, v0, v1, 2, col ?? '#a3342a', false, { net: 'grid', paper: true, door: true })
  }
  k.rect(-half - 0.1, half + 0.1, 0, v1 + 0.12, '#4a3426', 0.6)
  for (const e of [-1, 1]) screen(k, e < 0 ? -half : 0, e < 0 ? 0 : half, v0, v1, 'slats', col ?? '#6e4e36', false, { paper: true, door: true })
}

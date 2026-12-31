import { onCurtain } from './cardWorks'
import { solid } from './cardSolid'
import type { EastKind } from './cardEast'
import { gateHall } from './cardEastYard'
import { ROOM, guard, roomOnTop, type Guard } from './cardWatch'
import { farVine } from './cardField'
import { kit } from './cardKit'
import { charOf } from './cardBroken'
import { debris, smokeOf } from './cardDamage'
import { along, blaze, burn } from './cardFire'
import type { CardPart, Damage, Works } from './places'
import { CARD_W, INK, K, P, clamp, f, fade, flat, inkC, inkW, line, mix, moves, poly, raw, shade, tint, type Ctx, type Pt } from './cardDraw'

/**
 * Knolls, forts and kilns for scene card pictures (2026-12-21, after the Thornwick Blacks' kiln knoll came out as a
 * flat band of wall). A knoll is a broad mound with a flat top; anything standing on it is raised to its height. A
 * wall in open land is a fort: a ring of curtain walls turned a little to the eye, with squat towers at the corners,
 * a gatehouse in the front wall and a ditch round it; or, for a town wall, one long curtain across with towers along
 * it. Smoke rises in soft puffs from kilns, fires and chimneys.
 */

export interface Knoll {
  X: number
  z: number
  /** half-width across and half-depth, metres */
  rx: number
  rz: number
  /** height of the flat top */
  H: number
  /** its own colour */
  col?: string
  /** cut into this many steps, each behind a dry wall; vines may grow on them */
  steps?: number
  vines?: { bare: boolean; one: boolean }
  /** what happened to what grows on it */
  harm?: Damage
}

/** How much of every step is wall; the rest is sloping ground. */
const WALLED = 0.36
/** How far out a step's wall stands (1 is the foot of the hill, 0.5 its top), and how high the ground behind it is. */
const stepOut = (k: Knoll, i: number): number => 1 - (0.5 * i) / (k.steps ?? 1)
const stepUp = (k: Knoll, i: number): number => k.H * Math.sin((Math.PI / 2) * (i / (k.steps ?? 1)))

/** Height of the ground at (X, z): the knoll's flat top, falling away smoothly to nothing at its foot. */
export function knollHeight(k: Knoll | undefined, X: number, z: number): number {
  if (!k) return 0
  const rho = Math.hypot((X - k.X) / k.rx, (z - k.z) / k.rz)
  if (rho <= 0.5) return k.H
  if (rho >= 1) return 0
  if (k.steps) {
    // A low wall, then a slope up to the next one.
    const u = ((1 - rho) / 0.5) * k.steps
    const i = Math.min(k.steps - 1, Math.floor(u))
    return stepUp(k, i) + (stepUp(k, i + 1) - stepUp(k, i)) * (WALLED + (1 - WALLED) * (u - i))
  }
  return k.H * 0.5 * (1 + Math.cos((Math.PI * (rho - 0.5)) / 0.5))
}

/** Run a drawing with the ground raised by e metres (the eye stays where it is). */
export function raised(c: Ctx, e: number, run: () => void): void {
  if (e <= 0.01) return run()
  const saved = c.cam
  c.cam = { ...saved, CH: saved.CH - e }
  try {
    run()
  } finally {
    c.cam = saved
  }
}

/** The knoll's slices, far to near, so things on and behind it are hidden properly. Each returns a draw key (z). */
export function knollSlices(c: Ctx, k: Knoll, grass: string): { key: number; run: () => void }[] {
  const out: { key: number; run: () => void }[] = []
  const step = k.steps ? 0.8 : 1.6
  const x0 = k.X - k.rx
  const x1 = k.X + k.rx
  for (let zs = k.z + k.rz; zs >= k.z - k.rz; zs -= step) {
    const z = Math.max(1.2, zs)
    out.push({
      key: z,
      run: () => {
        const top: Pt[] = []
        for (let X = x0; X <= x1 + 0.01; X += k.steps ? 0.8 : 2) top.push(P(c, X, knollHeight(k, X, z), z))
        // Lighter toward its top, darker at its foot.
        const up = knollHeight(k, k.X, z) / k.H
        const col = mix(shade(grass, 0.88 + 0.16 * up), c.haze, fade(c, z) * 0.55)
        flat(c, [P(c, x0, 0, z), ...top, P(c, x1, 0, z)], col)
        if (z > k.z || k.steps) return
        // A faint contour stroke now and then, for the drawn look; and scrub, tufts and stones.
        if (Math.round((zs - k.z) / step) % 3 === 0) {
          const ridge = top.filter((_, i) => i > 0 && i < top.length - 1)
          if (ridge.length > 1) line(c, ridge, z, { sw: inkW(c, z) * 0.5, ink: mix(INK, col, 0.75) })
        }
        scrub(c, k, z, col)
      }
    })
  }
  if (k.steps) for (let i = 0; i < k.steps; i++) terrace(c, k, i, out)
  return out
}

/** What grows and lies on a hillside, sparse, in one slice of it. */
function scrub(c: Ctx, k: Knoll, z: number, col: string): void {
  const green = mix(mix(col, '#66703a', 0.55), c.haze, fade(c, z) * 0.4)
  for (let i = 0; i < 9; i++) {
    const X = k.X + (c.r() * 2 - 1) * k.rx * 0.96
    const h = knollHeight(k, X, z)
    if (h <= 0.05) continue
    const [[x, y], m, kind] = [P(c, X, h, z), K(c, z), c.r()]
    if (kind < 0.62) {
      const w = (0.5 + c.r() * 0.5) * m
      for (const a of [-0.5, -0.15, 0.2, 0.5]) line(c, [[x + a * w * 0.6, y], [x + a * w, y - w * (0.5 + c.r() * 0.35)]], z, { sw: Math.max(0.5, 0.07 * m), ink: shade(green, 0.8 + c.r() * 0.4) })
    } else if (kind < 0.9) {
      const w = (0.35 + c.r() * 0.45) * m
      const lobes = [[-0.75, 0.3, 0.42], [0.7, 0.28, 0.4], [-0.1, 0.5, 0.58]] as const
      for (const [part, up] of [[0.74, 0], [1.02, 0.14]] as const) raw(c, `<path d="${lobes.map(([u, v, r]) => ((R) => `M${f(x + u * w - R)},${f(y - (v + up) * w)} a${f(R)},${f(R)} 0 1 0 ${f(2 * R)},0 a${f(R)},${f(R)} 0 1 0 ${f(-2 * R)},0`)(r * w * (up ? 0.72 : 1))).join(' ')}" fill="${shade(green, part)}"/>`)
    } else {
      const w = (0.3 + c.r() * 0.4) * m
      flat(c, [[x - w, y + w * 0.1], [x - w * 0.7, y - w * 0.6], [x + w * 0.2, y - w * 0.8], [x + w, y - w * 0.2], [x + w * 0.9, y + w * 0.1]], mix('#9a9284', c.haze, fade(c, z)))
    }
  }
}

/** One step of a terraced hill: the dry wall that holds it up, bit by bit along its curve, and the vines above it. */
function terrace(c: Ctx, k: Knoll, i: number, out: { key: number; run: () => void }[]): void {
  const [y0, rho] = [stepUp(k, i), stepOut(k, i)]
  const y1 = y0 + (stepUp(k, i + 1) - y0) * WALLED
  const seen = (X: number, z: number): boolean => Math.abs(P(c, X, 0, z)[0] - CARD_W / 2) < CARD_W / 2 + 20
  const at = (a: number, out = rho): [number, number] => [k.X + Math.cos(a) * k.rx * out, k.z - Math.sin(a) * k.rz * out]
  const n = Math.round((Math.PI * k.rx * rho) / 1.7)
  for (let j = 0; j < n; j++) {
    const [p, q] = [at((Math.PI * j) / n), at((Math.PI * (j + 1)) / n)]
    const z = (p[1] + q[1]) / 2
    if (!seen(p[0], z) && !seen(q[0], z)) continue
    // Just nearer than the ground it holds.
    out.push({ key: Math.min(p[1], q[1]) - 0.45, run: () => {
      const lit = 0.84 + 0.2 * ((p[0] + q[0]) / 2 - k.X) / k.rx + (c.r() - 0.5) * 0.06
      const stone = mix(shade('#a09684', lit), c.haze, fade(c, z) * 0.8)
      const spot = (u: number, v: number): Pt => P(c, p[0] + (q[0] - p[0]) * u, y0 + (y1 - y0) * v, p[1] + (q[1] - p[1]) * u)
      flat(c, [spot(0, -0.06), spot(1, -0.06), spot(1, 1.03), spot(0, 1.03)], stone)
      const ink = { sw: inkW(c, z) * 0.45, ink: shade(stone, 0.68) }
      const rows = Math.max(2, Math.round((y1 - y0) / 0.3))
      for (let r = 1; r <= rows; r++) {
        if (r < rows) line(c, [spot(0, r / rows), spot(1, r / rows)], z, ink)
        const u = ((r % 2 ? 0.3 : 0.75) + c.r() * 0.15)
        line(c, [spot(u, (r - 1) / rows), spot(u, r / rows)], z, ink)
      }
      line(c, [spot(0, 1.03), spot(1, 1.03)], z, { sw: inkW(c, z) * 0.8, ink: shade(stone, c.snow ? 1.5 : 0.5) })
    } })
  }
  if (!k.vines || i === (k.steps ?? 0) - 1) return
  // A row or two along every step.
  const lost = k.harm === 'burnt' || k.harm === 'burnt-long-ago' || k.harm === 'destroyed'
  const alive = !lost && (!k.vines.bare || (k.vines.one && i === 1))
  for (const back of [0.3, 0.68]) {
    const r = rho - (0.5 / (k.steps ?? 1)) * back
    const m = Math.round((Math.PI * k.rx * r) / 1.5)
    for (let j = 1; j < m; j++) {
      const [X, z] = at((Math.PI * (j + 0.25 * back)) / m, r)
      if (!seen(X, z)) continue
      if (k.harm && k.harm !== 'ruined' && c.r() < 0.3) continue
      const green = alive && (!k.vines.one || back < 0.5)
      out.push({ key: z - 0.42, run: () => farVine(c, kit(c, X, knollHeight(k, X, z), z), !green, k.harm === 'burning' ? '#5e4a26' : undefined, k.harm === 'burnt') })
      if (k.harm === 'burning' && c.r() < 0.16) out.push({ key: z - 0.43, run: () => {
        const [q, high] = [K(c, z), 1.6 + c.r() * 2]
        blaze(c, along(c, P(c, X - 1.4, knollHeight(k, X, z), z), P(c, X + 1.4, knollHeight(k, X, z), z), high * q, high * 0.6 * q), { glow: 0.8 })
      } })
    }
  }
}

/** The knoll's outline against what lies behind it, drawn after the slices on its far half. */
export function knollOutline(c: Ctx, k: Knoll): void {
  const pts: Pt[] = []
  for (let X = k.X - k.rx; X <= k.X + k.rx + 0.01; X += 1.5) {
    let best: Pt | undefined
    for (let zs = k.z + k.rz; zs >= k.z - k.rz * 0.6; zs -= 1.6) {
      const p = P(c, X, knollHeight(k, X, zs), Math.max(1.2, zs))
      if (!best || p[1] < best[1]) best = p
    }
    if (best) pts.push(best)
  }
  line(c, pts, k.z, { sw: inkW(c, k.z) * 1.1 })
}

// ---------------------------------------------------------------- forts

export interface Fort {
  /** centre of the ring (or of the curtain), metres */
  X: number
  z: number
  /** ground height it stands on */
  e: number
  ring: boolean
  /** ring: width and depth; curtain: from u0 to u1 across */
  W: number
  D: number
  u0: number
  u1: number
  /** turn, radians (positive: the right side comes nearer) */
  th: number
  /** curtain height */
  Hw: number
  col: string
  /** tower spots along u for a curtain, or the number of towers round a ring */
  towers: number
  towerAt: number[]
  towerStyle?: string
  towerCol?: string
  gatehouse: boolean
  gateCol?: string
  /** an arch in the curtain when there is no gatehouse */
  gate: boolean
  banners: { col: string; col2: string }[]
  /** buildings inside whose roofs show over the wall */
  inner: { col?: string; roof?: string; style?: string }[]
  ditch: boolean
  sunRight: boolean
  snow: boolean
  roofCols: string[]
  /** an eastern land: great roofs stand on its gate and towers */
  land?: EastKind
  /** height of the ground under (X, z), for a fort on a knoll */
  ground?: (X: number, z: number) => number
  /** the watch: what is built against the gatehouse, and the guard room on top of it */
  guards?: Guard[]
  top?: CardPart
  /** broken walls and towers, no roofs or banners */
  ruined?: boolean
  /** masons are at it; one that is no more than half built is drawn as `ruined` */
  work?: Works
  /** what happened to it; `ruined` goes with the worst of these */
  harm?: Damage
}

/** No torch burns at a gate that has been fought over. */
const dark = (f: Fort): boolean => f.ruined === true || (!!f.harm && f.harm !== 'burning')

type W2 = [number, number]

function world(f: Fort, u: number, v: number): W2 {
  const cs = Math.cos(f.th)
  const sn = Math.sin(f.th)
  return [f.X + u * cs + v * sn, f.z - u * sn + v * cs]
}

/** Is a face with this outward normal (world X, z) turned toward the eye? */
function facing(n: W2, mid: W2): boolean {
  return n[0] * mid[0] + n[1] * mid[1] < 0
}

function normal(f: Fort, nu: number, nv: number): W2 {
  const cs = Math.cos(f.th)
  const sn = Math.sin(f.th)
  return [nu * cs + nv * sn, -nu * sn + nv * cs]
}

/** Brightness of a face from where the sun is. */
function lit(f: Fort, n: W2): number {
  const L: W2 = f.sunRight ? [0.7, -0.5] : [-0.7, -0.5]
  return 0.8 + 0.25 * Math.max(0, n[0] * L[0] + n[1] * L[1])
}

/** One stretch of wall between two points (local u, v), with courses and merlons. */
/** On a slope or over a ditch the stone goes on below the crest; on level ground it stands on the grass. */
const foot = (f: Fort): number => (f.e > 0 || f.ditch ? -1.6 : 0)

function wallFace(c: Ctx, f: Fort, a: W2, b: W2, n: W2, y0: number, y1: number, col: string, merlons = true): void {
  const A = world(f, a[0], a[1])
  const B = world(f, b[0], b[1])
  const zm = (A[1] + B[1]) / 2
  const fill = tint(c, shade(col, lit(f, n)), zm)
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (f.ruined) {
    // Broken down to stumps in places: the top goes up and down a course of stones at a time.
    const steps = Math.max(5, Math.round(len / 1.1))
    const on = (t: number, y: number): Pt => P(c, A[0] + (B[0] - A[0]) * t, y, A[1] + (B[1] - A[1]) * t)
    const phase = c.r() * 3
    const high = Array.from({ length: steps }, (_, i) => {
      const t = (i + 0.5) / steps
      const h = y1 * (0.3 + 0.62 * Math.abs(Math.sin(t * Math.min(5.3, 1.6 + len * 0.12) + a[0] * 0.7 + phase)) + (c.r() - 0.5) * 0.16)
      return Math.max(y0 + 0.6, Math.round(h / 0.6) * 0.6)
    })
    const top: Pt[] = high.flatMap((h, i): Pt[] => [on(i / steps, h), on((i + 1) / steps, h - c.r() * 0.12)])
    poly(c, [on(0, y0), on(1, y0), ...top.reverse()], fill, zm, { wobble: 0.5 })
    const ink = { sw: 0.6, ink: mix(INK, fill, 0.74) }
    for (let y = Math.ceil(y0 / 0.6) * 0.6, row = 0; y < y1; y += 0.6, row++)
      for (const [i, h] of high.entries()) {
        if (y > h - 0.3) continue
        if (c.r() < 0.6 && y > y0) line(c, [on(i / steps, y), on((i + 1) / steps, y)], zm, ink)
        if (c.r() < 0.4) line(c, [on((i + (row % 2 ? 0.3 : 0.8)) / steps, y), on((i + (row % 2 ? 0.3 : 0.8)) / steps, y + 0.6)], zm, ink)
      }
    return
  }
  poly(c, [P(c, A[0], y0, A[1]), P(c, B[0], y0, B[1]), P(c, B[0], y1, B[1]), P(c, A[0], y1, A[1])], fill, zm, { wobble: 0.6 })
  // No lamp behind it shines through.
  const [p, q] = [P(c, A[0], y1, A[1]), P(c, B[0], y1, B[1])]
  for (const l of c.lights) if (l.x > Math.min(p[0], q[0]) && l.x < Math.max(p[0], q[0]) && l.y > Math.max(p[1], q[1])) l.s = 0
  // Stone courses, faint.
  for (let y = y0 + 1.2, row = 0; y < y1 - 0.3; y += 1.2, row++) {
    line(c, [P(c, A[0], y, A[1]), P(c, B[0], y, B[1])], zm, { sw: 0.5, ink: mix(INK, fill, 0.78) })
    // A few block joints, staggered.
    for (let t = (row % 2 ? 0.06 : 0.12) + c.r() * 0.05; t < 0.97; t += 0.11 + c.r() * 0.08) {
      const p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t] as const
      line(c, [P(c, p[0], y, p[1]), P(c, p[0], Math.min(y1, y + 1.2), p[1])], zm, { sw: 0.5, ink: mix(INK, fill, 0.82) })
    }
  }
  if (!merlons) return
  const seg = 1.1
  const m = Math.max(2, Math.round(len / seg))
  for (let i = 0; i < m; i += 2) {
    // Some have been knocked off a wall that was fought over.
    if (f.harm && f.harm !== 'burning' && c.r() < 0.4) continue
    const t0 = i / m
    const t1 = Math.min(1, (i + 1) / m)
    const p0 = world(f, a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0)
    const p1 = world(f, a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)
    poly(c, [P(c, p0[0], y1, p0[1]), P(c, p1[0], y1, p1[1]), P(c, p1[0], y1 + 0.8, p1[1]), P(c, p0[0], y1 + 0.8, p0[1])], fill, zm, { sw: inkW(c, zm) * 0.7, wobble: 0.3 })
  }
}

/** A squat round tower (or a square one) standing at a world spot. */
function tower(c: Ctx, f: Fort, X: number, z: number, h: number, broken = !!f.ruined): void {
  const col = f.towerCol ?? f.col
  const style = f.land ? 'flat' : (f.towerStyle ?? 'battlement')
  const r = 2.9
  const zf = z - r * 0.6
  const k = K(c, zf)
  const [cx] = P(c, X, 0, zf)
  const yb = P(c, X, foot(f), zf)[1]
  const yt = P(c, X, h, zf)[1]
  const w = r * k
  const body = tint(c, col, zf)
  const yOf = (v: number): number => P(c, X, v, zf)[1]
  if (broken) {
    // A broken stump of a tower: the top falls away to one side in steps, and there is a dark gap.
    const [lo, hi] = [h * 0.42, h * 0.82]
    const n = 7
    const top = Array.from({ length: n }, (_, i): Pt[] => {
      const t = f.sunRight ? i / (n - 1) : 1 - i / (n - 1)
      const y = yOf(Math.round((hi - (hi - lo) * t ** 0.8 + (c.r() - 0.5) * 1.1) / 0.6) * 0.6)
      return [[cx - w + (2 * w * i) / n, y], [cx - w + (2 * w * (i + 1)) / n, y]]
    })
    poly(c, [[cx - w, yb], [cx + w, yb], ...top.flat().reverse()], body, zf, { wobble: 0.5 })
    const ink = { sw: 0.6, ink: mix(INK, body, 0.72) }
    for (let y = 0.6; y < hi; y += 0.6)
      for (const [i, [a, b]] of top.entries()) {
        const yy = yOf(y)
        if (yy < a[1] + 0.3 * k) continue
        if (c.r() < 0.65) line(c, [[a[0], yy], [b[0], yy]], zf, ink)
        if (c.r() < 0.4 && i) line(c, [[a[0] + 0.2 * k, yy], [a[0] + 0.2 * k, yy - 0.6 * k]], zf, ink)
      }
    const shadeOf = f.sunRight ? top.slice(0, 3) : top.slice(4)
    flat(c, [[shadeOf[0][0][0], yb], [shadeOf[2][1][0], yb], ...shadeOf.flat().reverse()], '#1a1408', ' opacity="0.16"')
    const [gx, gy] = P(c, X - 0.4, h * 0.3, zf)
    raw(c, `<rect x="${(gx - 0.35 * k).toFixed(1)}" y="${(gy - 1 * k).toFixed(1)}" width="${(0.7 * k).toFixed(1)}" height="${(1.4 * k).toFixed(1)}" fill="${tint(c, '#1e1610', zf)}"/>`)
    return
  }
  poly(
    c,
    [
      [cx - w, yb],
      [cx + w, yb],
      [cx + w, yt],
      [cx - w, yt]
    ],
    body,
    zf,
    { wobble: 0.6 }
  )
  // Round shading: the side away from the sun darker, a highlight toward it.
  const dark = f.sunRight ? [cx - w, cx - w * 0.15] : [cx + w * 0.15, cx + w]
  raw(c, `<rect x="${(dark[0] + 0.5).toFixed(1)}" y="${yt.toFixed(1)}" width="${(dark[1] - dark[0] - 1).toFixed(1)}" height="${(yb - yt).toFixed(1)}" fill="#1a1408" opacity="0.16"/>`)
  const hl = f.sunRight ? cx + w * 0.35 : cx - w * 0.55
  raw(c, `<rect x="${hl.toFixed(1)}" y="${yt.toFixed(1)}" width="${(w * 0.2).toFixed(1)}" height="${(yb - yt).toFixed(1)}" fill="#ffffff" opacity="0.1"/>`)
  for (let y = 0.9; y < h - 0.4; y += 0.9) {
    const yy = P(c, X, y, zf)[1]
    raw(c, `<path d="M${(cx - w).toFixed(1)},${yy.toFixed(1)} Q${cx.toFixed(1)},${(yy + w * 0.12).toFixed(1)} ${(cx + w).toFixed(1)},${yy.toFixed(1)}" fill="none" stroke="${mix(INK, body, 0.6)}" stroke-width="0.6"/>`)
  }
  // Arrow slits.
  for (const [u, y] of [[-0.9, h * 0.45], [0.8, h * 0.7]] as const) {
    const [sx, sy] = P(c, X + u, y, zf)
    raw(c, `<rect x="${(sx - 0.1 * k).toFixed(1)}" y="${(sy - 0.6 * k).toFixed(1)}" width="${(0.2 * k).toFixed(1)}" height="${(1.2 * k).toFixed(1)}" fill="${tint(c, '#1e1610', zf)}"/>`)
  }
  if (style === 'cone' || style === 'conical') {
    const tip = P(c, X, h + r * 2.3, zf)
    poly(c, [[cx - w * 1.12, yt], tip, [cx + w * 1.12, yt]], tint(c, f.roofCols[0] ?? '#5d4a3a', zf), zf)
    return
  }
  // A corbelled parapet a little wider than the tower, with merlons.
  const ov = 1.08
  const yp = P(c, X, h + 0.5, zf)[1]
  poly(c, [[cx - w * ov, yt + 0.2 * k], [cx + w * ov, yt + 0.2 * k], [cx + w * ov, yp], [cx - w * ov, yp]], body, zf, { sw: inkW(c, zf) * 0.8 })
  const n = 5
  for (let i = 0; i < n; i++) {
    const t0 = -1 + (2 * i + 0.25) / n
    const t1 = -1 + (2 * i + 1.15) / n
    const s = (t: number): number => cx + w * ov * Math.sin((t * Math.PI) / 2)
    const ym = P(c, X, h + 1.3, zf)[1]
    poly(c, [[s(t0), yp], [s(t1), yp], [s(t1), ym], [s(t0), ym]], body, zf, { sw: inkW(c, zf) * 0.7, wobble: 0.2 })
  }
}

function banner(c: Ctx, at: (u: number, y: number) => Pt, u: number, top: number, col: string, col2: string, z: number): void {
  const w = 0.55
  poly(c, [at(u - w, top), at(u + w, top), at(u + w, top - 2.8), at(u, top - 2.3), at(u - w, top - 2.8)], tint(c, col, z), z)
  const [cx, cy] = at(u, top - 1.1)
  raw(c, `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(0.22 * K(c, z)).toFixed(1)}" fill="${tint(c, col2, z)}" stroke="${inkC(c, z)}" stroke-width="${(inkW(c, z) * 0.6).toFixed(1)}"/>`)
  line(c, [at(u - w - 0.15, top + 0.05), at(u + w + 0.15, top + 0.05)], z, { sw: inkW(c, z) * 1.6, ink: tint(c, '#4a3020', z) })
}

function archOn(c: Ctx, at: (u: number, y: number) => Pt, u: number, w: number, h: number, z: number, unlit = false): void {
  const pts: Pt[] = []
  for (let i = 0; i <= 10; i++) {
    const t = Math.PI - (i / 10) * Math.PI
    pts.push(at(u + Math.cos(t) * w, h - w + Math.sin(t) * w))
  }
  poly(c, [at(u - w, 0), ...pts, at(u + w, 0)], tint(c, '#1e1610', z), z)
  // Torches either side of the gate after dark.
  if (!unlit && (c.time === 'night' || c.time === 'dusk')) {
    for (const s of [-1, 1]) {
      const [x, y] = at(u + s * (w + 0.6), h - 1.2)
      const k = K(c, z)
      moves(c, { kind: 'flame', x, y: y + 0.13 * k, w: 0.3 * k, h: 0.62 * k }, `<ellipse cx="${x.toFixed(1)}" cy="${(y - 0.15 * k).toFixed(1)}" rx="${(0.14 * k).toFixed(1)}" ry="${(0.28 * k).toFixed(1)}" fill="#ffb24a"/>`)
      c.lights.push({ x, y, r: 3.2 * k, s: 0.9, color: '#ffb24a' })
    }
  }
  // Portcullis bars.
  for (let x = u - w + 0.45; x < u + w; x += 0.45) line(c, [at(x, 0), at(x, h - w * 0.3)], z, { sw: Math.max(0.6, inkW(c, z) * 0.5), ink: tint(c, '#4a4038', z) })
}

/** The hall on top of a gate or a tower in the east. */
function hallOn(c: Ctx, f: Fort, land: EastKind, X: number, z: number, y: number, half: number, deep: number): void {
  const S = solid(c, X, z, -f.th, { Y: y })
  gateHall(S, land, { half, deep, lit: !f.harm && (c.time === 'night' || c.time === 'dusk'), roof: f.roofCols[0] })
  S.done()
}

/** The gatehouse: a block standing out of the front wall, with the gate, a parapet and banners. */
function gatehouse(c: Ctx, f: Fort, vFront: number): void {
  const gw = 4.6
  const land = f.ruined ? undefined : f.land
  const top = land ? undefined : f.top
  const gh = f.Hw + (land ? 0.8 : f.top ? 1.4 : 3.2)
  const v0 = vFront - 2.2
  const col = f.gateCol ?? f.col
  const faces: { a: W2; b: W2; n: W2 }[] = [
    { a: [-gw, v0], b: [gw, v0], n: [0, -1] },
    { a: [gw, v0], b: [gw, vFront], n: [1, 0] },
    { a: [-gw, vFront], b: [-gw, v0], n: [-1, 0] }
  ]
  for (const fc of faces) {
    const n = normal(f, fc.n[0], fc.n[1])
    const mid = world(f, (fc.a[0] + fc.b[0]) / 2, (fc.a[1] + fc.b[1]) / 2)
    if (facing(n, mid) || fc.n[1] === -1) wallFace(c, f, fc.a, fc.b, n, foot(f), gh, col, !f.top && !land)
  }
  const z = world(f, 0, v0)[1]
  const at = (u: number, y: number): Pt => {
    const w = world(f, u, v0 - 0.02)
    return P(c, w[0], y, w[1])
  }
  archOn(c, at, 0, 1.7, 4.4, z, dark(f))
  if (land) hallOn(c, f, land, ...world(f, 0, v0 + 2.3), gh, 4.7, 2.7)
  if (top) {
    const [X, zz] = world(f, 0, v0)
    const S = solid(c, X, zz, -f.th)
    roomOnTop(S, { ...top, color2: top.color2 ?? f.roofCols[0] }, col, gw, 0, 4.6, gh)
    S.done()
  }
  const bs = f.banners.slice(0, 3)
  const spots = bs.length === 1 ? [0] : bs.length === 2 ? [-2.9, 2.9] : [-2.9, 0, 2.9]
  bs.forEach((b, i) => banner(c, at, spots[i], spots[i] === 0 ? gh - 0.3 : gh - 0.6, b.col, b.col2, z))
}

/** Guard rooms against the wall beside the gate, turrets at the gatehouse's corners, sentry boxes before it. */
function theWatch(c: Ctx, f: Fort, vFront: number, add: (key: number, run: () => void) => void): void {
  for (const g of f.guards ?? []) {
    const block = f.gatehouse ? 4.6 : 1.9
    const v0 = f.gatehouse ? vFront - 2.2 : vFront
    const [u, v] = g.kind === 'room' ? [block + ROOM.w + 0.05, vFront - ROOM.d - 0.02] : g.kind === 'turret' ? [4.6, v0 + 0.1] : [2.7, v0 - 0.7]
    const [X, z] = world(f, g.at * u, v)
    // In front of the wall and the gatehouse, whichever way they are turned.
    add(Math.min(z, world(f, 0, v0)[1] - 0.1, f.gatehouse || g.kind !== 'room' ? 999 : z) - 0.05, () => {
      const S = solid(c, X, z, -f.th)
      guard(S, { ...g, p: { ...g.p, color2: g.p.color2 ?? f.roofCols[0] } }, f.gateCol ?? f.col)
      S.done()
    })
  }
}

/** Everything of the fort, in the right order, as draws keyed by distance. */
export function fortDraws(c: Ctx, f: Fort): { key: number; run: () => void }[] {
  const out: { key: number; run: () => void }[] = []
  const add = (key: number, run: () => void): void => {
    out.push({ key, run: () => raised(c, f.e, () => {
      const from = c.out.length
      run()
      const char = charOf(f.harm)
      if (char) burn(c, from, char)
    }) })
  }
  const blazing = (key: number, run: () => void): void => {
    if (f.harm === 'burning') out.push({ key, run: () => raised(c, f.e, run) })
  }
  /** Is this tower one of those that came down? */
  const down = (i: number): boolean => !!f.ruined || (!!f.harm && f.harm !== 'burning' && i % 3 === 1)
  const towerAt = (X: number, z: number, i: number): void => {
    const h = f.Hw + 3.4
    add(z - 2.9, () => {
      tower(c, f, X, z, h, down(i))
      if (f.land && !down(i)) hallOn(c, f, f.land, X, z - 0.4, h, 2.7, 2.6)
    })
    if (i % 2 === 0) blazing(z - 2.95, () => {
      const zf = z - 1.7
      const k = K(c, zf)
      blaze(c, along(c, P(c, X - 2.4, h + 0.6, zf), P(c, X + 2.4, h + 0.6, zf), 4.6 * k, 2.3 * k))
      smoke(c, X, h + 3, zf, smokeOf('burning', 1.7, c.r))
    })
  }
  /** The gate itself on fire. */
  const gateFire = (v: number): void => {
    if (!f.gatehouse && !f.gate) return
    const [X, z] = world(f, 0, v)
    blazing(z - 0.35, () => blaze(c, along(c, P(c, X - 1.2, 0, z - 0.3), P(c, X + 1.2, 0, z - 0.3), 3.4 * K(c, z), 1.3 * K(c, z))))
  }
  /** What fell lies before the wall. */
  const fell = (X0: number, X1: number, z: number): void => {
    if (!f.harm || f.harm === 'burning') return
    const n = f.harm === 'damaged' || f.harm === 'burnt' ? 3 : 6
    add(z, () => debris(c, Array.from({ length: n }, (_, i) => [X0 + ((i + 0.2 + c.r() * 0.6) / n) * (X1 - X0), z - c.r()]), { col: f.col, much: 1.5, char: charOf(f.harm) }))
  }
  if (f.work) {
    const front = f.ring ? -f.D / 2 : 0
    const [u0, u1] = f.ring ? [-f.W / 2 + 3.6, f.W / 2 - 3.6] : [f.u0, f.u1]
    const mid = f.gatehouse || f.gate ? 6 : 0
    const spans = ([[u0, -mid], [mid, u1]] as const).filter(([a, b]) => b - a > 3)
    spans.forEach(([a, b], i) => {
      const long = Math.min(b - a, f.work === 'repairs' || f.work === 'nearly-done' ? 5 : 13)
      if (f.work === 'nearly-done' && i) return
      // As near the gate as there is room, where the picture is.
      const [p, q] = i ? [a, a + long] : [b - long, b]
      add(world(f, 0, front)[1] - 0.6, () => onCurtain(c, world(f, 0, front), -f.th, f.work!, [p, q], 0, f.Hw + 0.6))
    })
  }
  if (f.ring) {
    const hw = f.W / 2
    const hd = f.D / 2
    const A: W2 = [-hw, -hd]
    const B: W2 = [hw, -hd]
    const C: W2 = [hw, hd]
    const Dd: W2 = [-hw, hd]
    const faces: { a: W2; b: W2; n: W2 }[] = [
      { a: A, b: B, n: [0, -1] },
      { a: B, b: C, n: [1, 0] },
      { a: C, b: Dd, n: [0, 1] },
      { a: Dd, b: A, n: [-1, 0] }
    ]
    // Roofs of the buildings inside, behind the front walls.
    f.inner.slice(0, 4).forEach((b, i) => {
      const u = -hw * 0.55 + (i % 2 ? hw * 0.75 : 0) + (i >= 2 ? hw * 0.35 : 0)
      const v = i >= 2 ? hd * 0.35 : -hd * 0.1
      const [X, z] = world(f, u, v)
      add(z, () => innerRoof(c, f, X, z, b, i))
      blazing(z - 0.05, () => {
        const k = K(c, z)
        const w = 4 + (i % 2) * 1.5
        blaze(c, [...along(c, P(c, X - w, f.Hw + 3.2, z), P(c, X + w, f.Hw + 3.2, z), 4 * k, 2.4 * k), ...along(c, P(c, X - w * 0.5, f.Hw + 6, z), P(c, X + w * 0.5, f.Hw + 6, z), 4.4 * k, 2.2 * k)])
        if (i < 2) smoke(c, X, f.Hw + 7, z, smokeOf('burning', 2.2, c.r))
      })
    })
    // With no roofs to see, the yard itself burns behind the wall.
    if (!f.inner.length) blazing(f.z, () => {
      const k = K(c, f.z)
      blaze(c, along(c, P(c, f.X - hw * 0.6, f.Hw * 0.7, f.z), P(c, f.X + hw * 0.6, f.Hw * 0.7, f.z), 6.5 * k, 3.4 * k))
      for (const u of [-0.35, 0.3]) smoke(c, f.X + u * hw, f.Hw + 2, f.z, smokeOf('burning', 2.3, c.r))
    })
    if (f.harm === 'burnt') out.push({ key: f.z, run: () => raised(c, f.e, () => smoke(c, f.X + hw * 0.2, f.Hw * 0.8, f.z, smokeOf('burnt', 1.6, c.r))) })
    fell(f.X - hw * 0.8, f.X + hw * 0.8, world(f, 0, -hd)[1] - 3.4)
    for (const fc of faces) {
      const n = normal(f, fc.n[0], fc.n[1])
      const ma = world(f, fc.a[0], fc.a[1])
      const mb = world(f, fc.b[0], fc.b[1])
      const mid: W2 = [(ma[0] + mb[0]) / 2, (ma[1] + mb[1]) / 2]
      if (!facing(n, mid)) continue
      const key = Math.min(ma[1], mb[1]) + Math.abs(ma[1] - mb[1]) * 0.5
      add(key, () => {
        if (f.ditch) ditchAlong(c, f, fc.a, fc.b, fc.n)
        wallFace(c, f, fc.a, fc.b, n, foot(f), f.Hw, f.col)
        if (fc.n[1] === -1 && !f.gatehouse && f.gate) {
          const at = (u: number, y: number): Pt => {
            const w = world(f, u, -hd - 0.02)
            return P(c, w[0], y, w[1])
          }
          archOn(c, at, 0, 1.6, 4.0, world(f, 0, -hd)[1], dark(f))
          f.banners.slice(0, 2).forEach((b, i) => banner(c, at, i ? 3.2 : -3.2, f.Hw - 0.4, b.col, b.col2, world(f, 0, -hd)[1]))
        }
      })
    }
    if (f.gatehouse) add(world(f, 0, -hd - 2.2)[1], () => gatehouse(c, f, -hd))
    gateFire(-hd - (f.gatehouse ? 2.2 : 0))
    theWatch(c, f, -hd, add)
    // Towers: the four corners first, then the middles of the walls.
    const spots: W2[] = [A, B, C, Dd, [0, hd], [-hw, 0], [hw, 0], [0, -hd]]
    const nT = clamp(f.towers, 0, f.gatehouse ? 7 : 8)
    for (let i = 0; i < nT; i++) {
      const [X, z] = world(f, spots[i][0], spots[i][1])
      towerAt(X, z, i)
    }
  } else {
    // One long curtain across, with towers along it.
    const n = normal(f, 0, -1)
    add(f.z + 0.5, () => {
      if (f.ditch) ditchAlong(c, f, [f.u0, 0], [f.u1, 0], [0, -1])
      wallFace(c, f, [f.u0, 0], [f.u1, 0], n, foot(f), f.Hw, f.col)
      if (!f.gatehouse && f.gate) {
        const at = (u: number, y: number): Pt => {
          const w = world(f, u, -0.02)
          return P(c, w[0], y, w[1])
        }
        archOn(c, at, 0, 1.6, 4.0, f.z, dark(f))
        f.banners.slice(0, 2).forEach((b, i) => banner(c, at, i ? 3.2 : -3.2, f.Hw - 0.4, b.col, b.col2, f.z))
      }
    })
    if (f.gatehouse) add(f.z - 2.2, () => gatehouse(c, f, 0))
    gateFire(f.gatehouse ? -2.2 : 0)
    theWatch(c, f, 0, add)
    for (const [i, u] of f.towerAt.entries()) towerAt(...world(f, u, 0), i)
    // Flames along the top of the wall, in stretches, and what burns behind it.
    for (const [i, t] of [0.16, 0.42, 0.63, 0.87].entries())
      blazing(f.z + 0.6 + (i % 2) * 6, () => {
        const X = f.X + f.u0 + (f.u1 - f.u0) * (t + (c.r() - 0.5) * 0.08)
        const k = K(c, f.z)
        blaze(c, along(c, P(c, X - 4, f.Hw * 0.8, f.z + 0.6), P(c, X + 4, f.Hw * 0.8, f.z + 0.6), (3.4 + c.r() * 2) * k, 2.2 * k))
        smoke(c, X, f.Hw + 1, f.z + 2, smokeOf('burning', 1.5, c.r))
      })
    fell(f.X + f.u0 * 0.7, f.X + f.u1 * 0.7, f.z - 2.6)
  }
  return out
}

/** A dry ditch in front of a wall: a dark, nettly hollow along its foot (on a knoll, just below the crest). */
function ditchAlong(c: Ctx, f: Fort, a: W2, b: W2, nl: W2): void {
  const steps = Math.max(8, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5))
  const near: Pt[] = []
  const far: Pt[] = []
  const tufts: [number, number, number][] = []
  let zSum = 0
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = a[0] + (b[0] - a[0]) * t
    const v = a[1] + (b[1] - a[1]) * t
    // Where the ground starts to fall away: the ditch sits there, so it shows from below.
    let d0 = 1.2
    if (f.ground) {
      for (d0 = 1.2; d0 < 30; d0 += 0.5) {
        const w = world(f, u + nl[0] * d0, v + nl[1] * d0)
        if (f.ground(w[0], w[1]) < f.e - 2.6) break
      }
    }
    const d1 = d0 + 3.5
    const pa = world(f, u + nl[0] * d0, v + nl[1] * d0)
    const pb = world(f, u + nl[0] * d1, v + nl[1] * d1)
    const ya = f.ground ? f.ground(pa[0], pa[1]) - f.e : 0
    const yb = f.ground ? f.ground(pb[0], pb[1]) - f.e : -1.4
    far.push(P(c, pa[0], ya + 0.02, pa[1]))
    near.push(P(c, pb[0], yb + 0.02, pb[1]))
    zSum += pa[1]
    tufts.push([pb[0] * 0.5 + pa[0] * 0.5, (ya + yb) / 2, pb[1] * 0.5 + pa[1] * 0.5])
  }
  const z = zSum / (steps + 1)
  poly(c, [...far, ...near.reverse()], tint(c, '#3e5226', z), z, { sw: inkW(c, z) * 0.5, wobble: 0.4 })
  for (const [X, Y, zz] of tufts) {
    const [x, y] = P(c, X + (c.r() - 0.5), Y, zz)
    const l = 0.6 * K(c, zz)
    raw(c, `<path d="M${x.toFixed(1)},${y.toFixed(1)} l${(-l * 0.3).toFixed(1)},${(-l).toFixed(1)} M${x.toFixed(1)},${y.toFixed(1)} l${(l * 0.35).toFixed(1)},${(-l * 0.85).toFixed(1)}" stroke="${tint(c, '#24320f', zz)}" stroke-width="1.1" opacity="0.8"/>`)
  }
}

function innerRoof(c: Ctx, f: Fort, X: number, z: number, b: { col?: string; roof?: string; style?: string }, i: number): void {
  const w = 9 + (i % 2) * 3
  const h = f.Hw + 3
  const roof = tint(c, b.roof ?? f.roofCols[i % f.roofCols.length] ?? '#6e5640', z)
  const wall = tint(c, b.col ?? '#cdb48c', z)
  const ridge = h + 3.2
  poly(c, [P(c, X - w / 2, 0, z), P(c, X + w / 2, 0, z), P(c, X + w / 2, h, z), P(c, X - w / 2, h, z)], wall, z)
  poly(c, [P(c, X - w / 2 - 0.4, h, z), P(c, X - w / 2 + 2.4, ridge, z), P(c, X + w / 2 - 2.4, ridge, z), P(c, X + w / 2 + 0.4, h, z)], f.snow ? mix(roof, '#f4f4f8', 0.7) : roof, z)
}

// ---------------------------------------------------------------- smoke

/** Smoke in soft puffs rising from a point, leaning with the wind and spreading as it climbs. */
export function smoke(c: Ctx, X: number, Y: number, z: number, opts: { col?: string; size?: number; lean?: number } = {}): void {
  const s = opts.size ?? 1
  const lean = opts.lean ?? 1
  const col = opts.col ?? '#e2ded6'
  const puffs: string[] = []
  const at: [number, number, number][] = []
  for (let i = 0; i < 11; i++) {
    const t = i / 10
    const y = Y + 0.4 + i * 1.25 * s
    const x = X + lean * (t * t * 7 + Math.sin(i * 1.7) * 0.25) * s
    const r = (0.45 + t * 2.4) * s
    const [px, py] = P(c, x, y, z)
    const rr = r * K(c, z)
    at.push([px, py, rr])
    if (py + rr < 0) break
    puffs.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rr.toFixed(1)}" fill="${tint(c, col, z)}" opacity="${(0.6 - t * 0.38).toFixed(2)}"/>`)
  }
  moves(c, { kind: 'smoke', puffs: at, col: tint(c, col, z) }, `<g filter="url(#blur6${c.id})">${puffs.join('')}</g>`)
}

/** How far across the view is at distance z (half-width, metres). */
export const halfViewAt = (c: Ctx, z: number): number => (CARD_W / 2 / c.cam.F) * z

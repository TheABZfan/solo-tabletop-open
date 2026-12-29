import { K, P, f, groundShadow, inkC, inkW, mix, poly, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import { hull } from './cardGround'
import { kitAt, type Kit } from './cardKit'
import { sunSide } from './cardRich'
import { gash, holedRoof, rags, snapped, torn, wound, type Harm } from './cardHarm'

/**
 * Things with a real shape (2026-12-24), so that they can be seen from any side: every thing in a scene is made of boxes,
 * beams, round pieces, sheets and limbs in its own metres (u to its right, v up, w away from its front), turned as it
 * stands in the place and drawn far to near, each side as light as the way it faces. `turn` 0 faces us; a positive turn
 * brings its front round to the right. A thing can also lie on its side.
 */

export type P3 = [u: number, v: number, w: number]
export type Face = 'front' | 'back' | 'left' | 'right' | 'top' | 'under'

const PI = Math.PI
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const between = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Where its own right, up and away point in the world. */
type Axes = [P3, P3, P3]

export interface BoxLook {
  /** How thick its ink is (1 is the full line). */
  thin?: number
  top?: string
  /** Drawn on every upright side in view: metres from the middle of its foot. */
  on?: (k: Kit, half: number, high: number, face: Face) => void
  /** Drawn on its top: metres from its middle. */
  onTop?: (k: Kit) => void
  /** It stands on something: nothing of its underside shows. */
  sits?: boolean
}
export interface RoundLook {
  thin?: number
  /** How much it swells in the middle. */
  belly?: number
  /** Colour of its ends. */
  end?: string
  /** Hoops: how far along (0 to 1), how wide, and their colour. */
  hoops?: [at: number, wide: number, col: string][]
  /** Lines along it: how many all round. */
  staves?: number
  /** Drawn on an end that shows, in metres from its middle; `far` is the end it runs to. */
  onEnd?: (k: Kit, far: boolean) => void
  /** Without the dark and the light along it. */
  plain?: boolean
}

/** Drawn before all else of a thing: what we only see from below. */
export const UNDERSIDE = -3

export class Solid {
  /** Higher ones lie on lower ones; within one, what is further off is drawn first. */
  layer = 0
  /** It is broken or burnt: every piece of it may be the worse for that. */
  harm?: Harm
  private todo: { layer: number; far: number; run: () => void }[] = []

  constructor(
    readonly c: Ctx,
    readonly foot: P3,
    readonly axes: Axes
  ) {}

  // -------------------------------------------------------------- where things are

  world(p: P3): P3 {
    const [U, V, W] = this.axes
    return add(add(add(this.foot, U, p[0]), V, p[1]), W, p[2])
  }
  way(n: P3): P3 {
    const [U, V, W] = this.axes
    return add(add([U[0] * n[0], U[1] * n[0], U[2] * n[0]], V, n[1]), W, n[2])
  }
  /** A point of it in the picture. */
  at(p: P3): Pt {
    return P(this.c, ...this.world(p))
  }
  private toEye(p: P3): P3 {
    const [x, y, z] = this.world(p)
    return [-x, this.c.cam.CH - y, -z]
  }
  far(p: P3): number {
    return Math.hypot(...this.toEye(p))
  }
  /** Is a side that looks this way, here, turned toward us? */
  sees(n: P3, p: P3): boolean {
    return dot(this.way(n), this.toEye(p)) > 0
  }
  /** How light a side is that looks this way. */
  lit(n: P3): number {
    const [x, y, z] = this.way(n)
    return 0.78 + 0.22 * Math.max(0, -z) + (y > 0 ? 0.34 : 0.16) * y + 0.05 * x * sunSide(this.c)
  }
  k(p: P3): number {
    return K(this.c, this.world(p)[2])
  }
  /** Is it seen mostly from its front or back, rather than from an end? */
  get broad(): boolean {
    return Math.abs(this.axes[0][0]) > 0.7
  }

  // -------------------------------------------------------------- the order of drawing

  /** Something drawn at this place among the rest of it. */
  add(p: P3, run: () => void, layer = this.layer): void {
    this.todo.push({ layer, far: this.far(p), run })
  }
  /** Draw all of it, far to near. */
  done(): void {
    // Seen from below, what lies on top is behind what it lies on.
    const up = dot(this.axes[1], this.toEye([0, 0, 0])) >= 0 || this.axes[1][1] > 0.9 ? 1 : -1
    const list = this.todo
    this.todo = []
    list.sort((a, b) => (a.layer - b.layer) * up || b.far - a.far)
    for (const q of list) q.run()
  }
  /** Another thing that belongs to it, in its own metres from there, turned. */
  part(p: P3, turn: number, draw: (s: Solid) => void, fall?: Fall): void {
    this.add(p, () => {
      const [U, V, W] = this.axes
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
      const s = new Solid(this.c, this.world(p), fallen([add([U[0] * cs, U[1] * cs, U[2] * cs], W, sn), V, add([W[0] * cs, W[1] * cs, W[2] * cs], U, -sn)], fall))
      s.harm = this.harm
      draw(s)
      s.done()
    })
  }

  // -------------------------------------------------------------- surfaces to draw on

  /** A kit on a flat surface through `o`: its u runs along `a`, its v along `b`; `n` is the way it looks. */
  face(o: P3, a: P3, b: P3, n?: P3): Kit {
    return kitAt(this.c, Math.max(0.5, this.world(o)[2]), this.k(o), (u, v) => this.at(add(add(o, a, u), b, v)), n ? this.lit(n) : 1, true)
  }
  /** Something small and flat-on to us, standing here: goods, a flame, a mug. */
  put(p: P3, draw: (k: Kit) => void, layer = this.layer): void {
    if (this.harm?.empty && this.harm.r() < 0.4 + this.harm.much * 0.6) return
    this.add(p, () => draw(this.here(p)), layer)
  }
  /** A kit flat-on to us with its foot here. */
  here(p: P3): Kit {
    const [x, y] = this.at(p)
    const k = this.k(p)
    return kitAt(this.c, Math.max(0.5, this.world(p)[2]), k, (u, v) => [x + u * k, y - v * k])
  }

  /** Something flat on an upright line across it (a sign, cloth, a shield), seen from its front or its back. */
  panel(w: number, draw: (k: Kit, front: boolean) => void, at: P3 = [0, 1, w], layer = this.layer): void {
    this.add([at[0], at[1], w], () => {
      const front = this.sees([0, 0, -1], [at[0], at[1], w])
      draw(this.face([0, 0, w], [1, 0, 0], [0, 1, 0], [0, 0, front ? -1 : 1]), front)
    }, layer)
  }
  /** Something on its outside, here, where it looks this way (level): only when that shows. Metres from that point. */
  mark(p: P3, n: P3, draw: (k: Kit) => void, layer = this.layer + 0.1): void {
    this.add(p, () => {
      const way = unit(n)
      if (this.sees(way, p)) draw(this.face(p, [-way[2], 0, way[0]], [0, 1, 0], way))
    }, layer)
  }

  // -------------------------------------------------------------- shapes

  private ink(p: P3, thin: number): { sw: number; wobble: number } {
    const z = Math.max(0.5, this.world(p)[2])
    const sw = Math.min(inkW(this.c, z) * thin, Math.max(0.5, this.k(p) * 0.035))
    return { sw, wobble: Math.min(1, sw * 0.5, this.k(p) * 0.015) }
  }
  private col(col: string, p: P3, lit = 1): string {
    return tint(this.c, lit === 1 ? col : shade(col, lit), this.world(p)[2])
  }

  /** A box. Only the sides that show are drawn. */
  box(u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, col: string, o: BoxLook = {}): void {
    const mid: P3 = [(u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2]
    this.add(mid, () => this.boxNow(u0, u1, v0, v1, w0, w1, col, o))
  }
  boxNow(u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, col: string, o: BoxLook = {}): void {
    const h = this.harm
    // Boards go missing, never what the rest stands on.
    if (h && !h.stone && v0 > 0.12 && (u1 - u0) * (w1 - w0) < 0.3 && Math.max(u1 - u0, w1 - w0) > 0.4 && Math.min(u1 - u0, v1 - v0, w1 - w0) < 0.08 && h.r() < h.much * 0.3) return
    if (h) {
      const { on, onTop } = o
      const top = Math.min(u1 - u0, w1 - w0)
      o = {
        ...o,
        on: (k, half, high, face) => {
          on?.(k, half, high, face)
          wound(k, h, half, high)
        },
        onTop: (k) => {
          onTop?.(k)
          if (top > 0.3) wound(k, h, (u1 - u0) / 2, (w1 - w0) / 2, -(w1 - w0) / 2)
        }
      }
    }
    const [mu, mw, hu, hw, hv] = [(u0 + u1) / 2, (w0 + w1) / 2, (u1 - u0) / 2, (w1 - w0) / 2, v1 - v0]
    const sides: [Face, P3, P3, P3, number][] = [
      ['back', [0, 0, 1], [mu, v0, w1], [-1, 0, 0], hu],
      ['left', [-1, 0, 0], [u0, v0, mw], [0, 0, -1], hw],
      ['right', [1, 0, 0], [u1, v0, mw], [0, 0, 1], hw],
      ['front', [0, 0, -1], [mu, v0, w0], [1, 0, 0], hu]
    ]
    const thin = o.thin ?? 0.8
    for (const [name, y, n] of [['under', v0, -1], ['top', v1, 1]] as const) {
      const way: P3 = [0, n, 0]
      if (!this.sees(way, [mu, y, mw]) || (name === 'under' && o.sits)) continue
      const own = name === 'top' ? (o.top ?? col) : col
      const snowy = this.c.snow && this.way(way)[1] > 0.7
      const q = this.face([mu, y, mw], [1, 0, 0], [0, 0, 1], way)
      q.shape([[-hu, -hw], [hu, -hw], [hu, hw], [-hu, hw]], snowy ? mix(own, '#f2f5fb', 0.88) : own, thin)
      if (name === 'top' && !snowy) o.onTop?.(q)
    }
    // An end that is nearly edge-on would only be a sliver of ink.
    for (const [name, n, p, a, half] of sides) {
      if (!this.sees(n, p)) continue
      const q = this.face(p, a, [0, 1, 0], n)
      q.shape([[-half, 0], [half, 0], [half, hv], [-half, hv]], col, thin)
      o.on?.(q, half, hv, name)
    }
  }

  /** A flat piece through these points (cloth, a roof, a board): light as the way it faces, on whichever side we see. */
  sheet(pts: P3[], col: string, thin = 0.8, o: { lit?: number; snow?: boolean; layer?: number; on?: (k: Kit) => void } = {}): void {
    const mid = pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0] as P3)
    this.add(mid, () => this.sheetNow(pts, col, thin, o), o.layer ?? this.layer)
  }
  sheetNow(pts: P3[], col: string, thin = 0.8, o: { lit?: number; snow?: boolean; on?: (k: Kit) => void } = {}): void {
    const mid = pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0] as P3)
    let n = unit(cross(add(pts[1], pts[0], -1), add(pts[pts.length - 1], pts[0], -1)))
    if (!this.sees(n, mid)) n = [-n[0], -n[1], -n[2]]
    const own = o.snow !== false && this.c.snow && this.way(n)[1] > 0.4 ? mix(col, '#f2f5fb', 0.8) : col
    if (this.harm && !this.harm.stone) pts = torn(this.harm, pts)
    poly(this.c, pts.map((p) => this.at(p)), this.col(own, mid, (o.lit ?? 1) * this.lit(n)), this.world(mid)[2], this.ink(mid, thin))
  }

  /** A post, plank or pole from a to b, so many metres thick. */
  beam(a: P3, b: P3, thick: number, col: string, thin = 0.7, layer = this.layer): void {
    this.add(between(a, b, 0.5), () => this.beamNow(a, b, thick, col, thin), layer)
  }
  beamNow(a: P3, b: P3, thick: number, col: string, thin = 0.7): void {
    const h = this.harm
    if (h) {
      // Its pieces are not broken again.
      this.harm = undefined
      const done = snapped(this, h, a, b, thick, col, thin)
      this.harm = h
      if (done) return
    }
    const mid = between(a, b, 0.5)
    let [p, q] = [this.at(a), this.at(b)]
    const [ra, rb] = [(thick / 2) * this.k(a), (thick / 2) * this.k(b)]
    let l = Math.hypot(q[0] - p[0], q[1] - p[1])
    // End-on: its end is all there is to see.
    if (l < ra + rb) {
      const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      const d: Pt = l > 0.01 ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : [0, -1]
      const h = (ra + rb) / 2
      ;[p, q, l] = [[mx - d[0] * h, my - d[1] * h], [mx + d[0] * h, my + d[1] * h], 2 * h]
    }
    const [nx, ny] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]
    const z = this.way(unit(add(b, a, -1)))[2]
    poly(
      this.c,
      [
        [p[0] + nx * ra, p[1] + ny * ra],
        [q[0] + nx * rb, q[1] + ny * rb],
        [q[0] - nx * rb, q[1] - ny * rb],
        [p[0] - nx * ra, p[1] - ny * ra]
      ],
      this.col(col, mid, 0.78 + 0.22 * Math.sqrt(Math.max(0, 1 - z * z))),
      this.world(mid)[2],
      this.ink(mid, thin)
    )
  }
  /** A line on it with no ink round it. */
  line(pts: P3[], col: string, thick: number, layer = this.layer): void {
    this.add(pts[Math.floor(pts.length / 2)], () => this.lineNow(pts, col, thick), layer)
  }
  lineNow(pts: P3[], col: string, thick: number): void {
    const mid = pts[Math.floor(pts.length / 2)]
    raw(this.c, `<path d="M${pts.map((p) => this.at(p).map(f).join(',')).join(' L')}" fill="none" stroke="${this.col(col, mid)}" stroke-width="${f(Math.max(0.6, thick * this.k(mid)))}" stroke-linecap="round" stroke-linejoin="round"/>`)
  }
  /** Bent iron or rope: a line with ink round it. */
  rod(pts: P3[], col: string, thick: number, layer = this.layer): void {
    this.add(pts[Math.floor(pts.length / 2)], () => this.rodNow(pts, col, thick), layer)
  }
  rodNow(pts: P3[], col: string, thick: number): void {
    const mid = pts[Math.floor(pts.length / 2)]
    const [k, z] = [this.k(mid), this.world(mid)[2]]
    const d = `M${pts.map((p) => this.at(p).map(f).join(',')).join(' L')}`
    raw(this.c, `<path d="${d}" fill="none" stroke="${inkC(this.c, z)}" stroke-width="${f(Math.max(1, thick * k + 1.3 * this.ink(mid, 0.8).sw))}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${this.col(col, mid)}" stroke-width="${f(Math.max(0.6, thick * k))}" stroke-linecap="round" stroke-linejoin="round"/>`)
  }

  /** Points round an axis: a circle of radius r about p, square to d. */
  private ring(p: P3, d: P3, r: number, n = 24): P3[] {
    const a = unit(cross(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]))
    const b = cross(d, a)
    return Array.from({ length: n }, (_, i) => add(add(p, a, Math.cos((i / n) * 2 * PI) * r), b, Math.sin((i / n) * 2 * PI) * r))
  }

  /** Something round from a to b (a cask, a log, a wheel, a post), as thick as ra at a and rb at b. */
  tube(a: P3, b: P3, ra: number, rb: number, col: string, o: RoundLook = {}): void {
    this.add(between(a, b, 0.5), () => this.tubeNow(a, b, ra, rb, col, o))
  }
  tubeNow(a: P3, b: P3, ra: number, rb: number, col: string, o: RoundLook = {}): void {
    if (this.harm) {
      const h = this.harm
      this.harm = undefined
      this.tubeNow(a, b, ra, rb, col, o)
      this.harm = h
      const m = between(a, b, 0.35 + h.r() * 0.3)
      const e = unit(this.toEye(m))
      // On the round of it, toward us.
      const [x, y, z] = [dot(e, this.axes[0]), dot(e, this.axes[1]), dot(e, this.axes[2])]
      const long = Math.hypot(...add(b, a, -1))
      if (Math.min(ra, rb) > 0.12 && long > 0.3) gash(this, h, add(m, unit([x, Math.abs(a[1] - b[1]) > long * 0.7 ? 0 : y, z]), Math.max(ra, rb)), Math.max(ra, rb), Math.abs(a[1] - b[1]) > long * 0.7 ? long : Math.max(ra, rb) * 2)
      return
    }
    const { c } = this
    const d = unit(add(b, a, -1))
    const mid = between(a, b, 0.5)
    const z = Math.max(0.5, this.world(mid)[2])
    const r = (t: number): number => ra + (rb - ra) * t + (o.belly ?? 0) * 4 * t * (1 - t)
    const N = 24
    const at = (t: number): P3[] => this.ring(between(a, b, t), d, r(t), N)
    const steps = o.belly ? [0, 0.25, 0.5, 0.75, 1] : [0, 1]
    const along = this.way(d)
    const side = 0.78 + 0.22 * Math.sqrt(Math.max(0, 1 - along[2] ** 2))
    const { sw } = this.ink(mid, o.thin ?? 0.8)
    const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`
    raw(c, `<path d="${path(hull(steps.flatMap((t) => at(t).map((p) => this.at(p)))))}" fill="${this.col(col, mid, side)}" stroke="${inkC(c, z)}" stroke-width="${f(sw)}" stroke-linejoin="round"/>`)
    // The stretch of its round that we see.
    const m = at(0.5)
    const seen = m.map((p) => this.sees(add(p, mid, -1), p))
    const from = seen.findIndex((s, i) => s && !seen[(i + N - 1) % N])
    const n = seen.filter(Boolean).length
    if (from >= 0 && n > 2) {
      const arc = (t: number, i0: number, i1: number): Pt[] => {
        const g = at(t)
        const out: Pt[] = []
        for (let i = i0; i <= i1; i++) out.push(this.at(g[(from + i) % N]))
        return out
      }
      if (!o.plain) {
        const light = (i: number): number => {
          const w = this.way(unit(add(m[(from + i) % N], mid, -1)))
          return w[0] * sunSide(c) + w[1]
        }
        const turned = light(0) > light(n - 1)
        const band = (x0: number, x1: number, fill: string, op: number): void => {
          const [i0, i1] = turned ? [Math.round((1 - x1) * (n - 1)), Math.round((1 - x0) * (n - 1))] : [Math.round(x0 * (n - 1)), Math.round(x1 * (n - 1))]
          if (i1 > i0) raw(c, `<path d="${path([...steps.flatMap((t) => arc(t, i0, i0)), ...[...steps].reverse().flatMap((t) => arc(t, i1, i1))])}" fill="${fill}" opacity="${op}"/>`)
        }
        band(0, 0.4, '#000', 0.18)
        band(0.66, 0.85, '#fff', 0.15)
      }
      if (o.staves) {
        const every = N / o.staves
        for (let i = 0; i < N; i += every) {
          const j = (Math.round(i) - from + N) % N
          if (j > 0 && j < n - 1) raw(c, `<path d="M${steps.map((t) => arc(t, j, j)[0].map(f).join(',')).join(' L')}" fill="none" stroke="${this.col(col, mid, side * 0.66)}" stroke-width="${f(Math.max(0.5, 0.013 * this.k(mid)))}"/>`)
        }
      }
      for (const [t, wide, hoop] of o.hoops ?? []) raw(c, `<path d="M${arc(t, 0, n - 1).map(([x, y]) => `${f(x)},${f(y)}`).join(' L')}" fill="none" stroke="${this.col(hoop, mid, side)}" stroke-width="${f(Math.max(0.6, wide * this.k(mid)))}"/>`)
    }
    for (const [p, way, rr, isFar] of [[a, [-d[0], -d[1], -d[2]] as P3, ra, false], [b, d, rb, true]] as const) {
      if (!this.sees(way, p)) continue
      const e1 = Math.abs(d[1]) > 0.9 ? ([1, 0, 0] as P3) : unit(cross([0, 1, 0], way).map((x) => -x) as P3)
      const e2: P3 = Math.abs(d[1]) > 0.9 ? [0, 0, 1] : cross(way, e1).map((x) => -x) as P3
      const q = this.face(p, e1, e2[1] < -0.01 ? (e2.map((x) => -x) as P3) : e2, way)
      const snowy = c.snow && this.way(way)[1] > 0.7
      q.oval(0, 0, rr, rr, snowy ? mix(o.end ?? col, '#f2f5fb', 0.85) : (o.end ?? col), o.thin ?? 0.8)
      o.onEnd?.(q, isFar)
    }
  }
  /** A round upright post. */
  post(u: number, w: number, v0: number, v1: number, r: number, col: string, o: RoundLook = {}): void {
    this.tube([u, v0, w], [u, v1, w], r, r, col, o)
  }

  /**
   * Something round about an upright line, its outline given as [radius, height] from the foot up: a jar, a bowl, a bell.
   * `flat` is how deep it is for its width (a body is flatter than a jar).
   */
  turned(u: number, w: number, outline: [r: number, v: number][], col: string, o: { thin?: number; top?: string; lines?: [v: number, col: string, wide: number][]; plain?: boolean; flat?: number; after?: (k: Kit) => void } = {}): void {
    this.add([u, outline[0][1], w], () => this.turnedNow(u, w, outline, col, o))
  }
  turnedNow(u: number, w: number, outline: [r: number, v: number][], col: string, o: { thin?: number; top?: string; lines?: [v: number, col: string, wide: number][]; plain?: boolean; flat?: number; after?: (k: Kit) => void } = {}): void {
    if (this.harm) {
      const h = this.harm
      this.harm = undefined
      this.turnedNow(u, w, outline, col, o)
      this.harm = h
      const [v0, v1] = [outline[0][1], outline[outline.length - 1][1]]
      const m = outline[Math.floor(outline.length / 2)]
      const e = unit(this.toEye([u, m[1], w]))
      if (m[0] > 0.12) gash(this, h, [u + dot(e, this.axes[0]) * m[0] * 0.9, (v0 + v1) / 2, w + dot(e, this.axes[2]) * m[0] * 0.9], m[0], Math.max(0.2, v1 - v0))
      return
    }
    const { c } = this
    const foot: P3 = [u, 0, w]
    const thin = o.thin ?? 0.8
    // Lying down it is a row of round pieces.
    if (this.axes[1][1] < 0.9) {
      const z = this.world(foot)[2]
      const rings = outline.map(([r, v]) => this.ring([u, v, w], [0, 1, 0], Math.max(0.01, r), 18).map((p) => this.at(p)))
      const shapes = rings.slice(1).map((g, i) => `M${hull([...rings[i], ...g]).map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`)
      const { sw } = this.ink(foot, thin)
      const fill = this.col(col, foot, 0.95)
      raw(c, `<path d="${shapes.join(' ')}" fill="${inkC(c, z)}" stroke="${inkC(c, z)}" stroke-width="${f(sw * 2)}" stroke-linejoin="round"/>${shapes.map((d) => `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="0.5"/>`).join('')}`)
      const [r, v] = outline[outline.length - 1]
      if (r > 0.03 && this.sees([0, 1, 0], [u, v, w])) this.face([u, v, w], [1, 0, 0], [0, 0, 1], [0, 1, 0]).oval(0, 0, r, r, o.top ?? shade(col, 0.4), thin)
      return
    }
    const q = this.here(foot)
    const kz = Math.max(1, this.world(foot)[2])
    const round = (v: number): number => Math.max(0.05, Math.abs(c.cam.CH - this.world([u, v, w])[1]) / kz)
    const [cs, sn] = [this.axes[0][0], this.axes[0][2]]
    const wide = (r: number): number => r * Math.hypot(cs, (o.flat ?? 1) * sn)
    const deep = (r: number): number => r * Math.hypot(sn, (o.flat ?? 1) * cs)
    const bow = (r: number, v: number, a: number, b: number): Pt[] => Array.from({ length: 11 }, (_, i): Pt => [Math.cos(a + ((b - a) * i) / 10) * wide(r), v + Math.sin(a + ((b - a) * i) / 10) * deep(r) * round(v)])
    const [r0, v0] = outline[0]
    const [r1, v1] = outline[outline.length - 1]
    const all: Pt[] = [...bow(r0, v0, PI, 2 * PI), ...outline.slice(1, -1).map(([r, v]): Pt => [wide(r), v]), ...bow(r1, v1, 0, PI), ...outline.slice(1, -1).reverse().map(([r, v]): Pt => [-wide(r), v])]
    q.shape(all, col, thin)
    if (!o.plain) {
      const s = sunSide(c)
      const strip = (x0: number, x1: number): Pt[] => [...outline.map(([r, v]): Pt => [wide(r) * x0, v]), ...[...outline].reverse().map(([r, v]): Pt => [wide(r) * x1, v])]
      q.dark(strip(-s * 0.97, -s * 0.42), 0.16)
      q.dark(strip(s * 0.4, s * 0.66), 0.14, '#fff')
    }
    const at = (v: number): number => {
      const i = Math.max(1, outline.findIndex(([, y]) => y >= v))
      const [[ra, va], [rb, vb]] = [outline[i - 1], outline[i]]
      return ra + (rb - ra) * ((v - va) / Math.max(0.001, vb - va))
    }
    for (const [v, line, thick] of o.lines ?? []) q.ln(bow(at(v), v, PI, 2 * PI), line, thick)
    if (r1 > 0.03 && this.world([u, v1, w])[1] < c.cam.CH) {
      q.shape(bow(r1, v1, 0, 1.8 * PI), c.snow && !o.top ? mix(col, '#f2f5fb', 0.85) : (o.top ?? shade(col, 1.12)), thin)
    }
    o.after?.(q)
  }

  /** A round cover from u0 to u1 along it: a wagon's canvas, a chest's lid. Its ends are drawn on by `onEnd`. */
  vault(u0: number, u1: number, w0: number, w1: number, v0: number, rise: number, col: string, o: { ribs?: [every: number, col: string]; onEnd?: (k: Kit) => void; full?: number; snow?: boolean } = {}): void {
    this.add([(u0 + u1) / 2, v0 + rise / 2, (w0 + w1) / 2], () => {
      const { c } = this
      const [mw, hw, N] = [(w0 + w1) / 2, (w1 - w0) / 2, 10]
      // Fuller than half a circle, as cloth over hoops is.
      const e = o.full ?? 1
      const bow = (i: number): [number, number] => {
        const a = (i / N) * PI
        const [x, y] = [Math.cos(a), Math.sin(a)]
        return [mw + Math.sign(x) * Math.abs(x) ** e * hw, v0 + y ** e * rise]
      }
      const mid: P3 = [(u0 + u1) / 2, v0 + rise / 2, mw]
      const z = this.world(mid)[2]
      const ends = [u0, u1].map((u) => Array.from({ length: N + 1 }, (_, i): P3 => [u, bow(i)[1], bow(i)[0]]))
      const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')}`
      for (let i = 0; i < N; i++) {
        const [[wa, va], [wb, vb]] = [bow(i), bow(i + 1)]
        const n = unit([0, wa - wb, vb - va].map((x, j) => (j === 1 ? Math.abs(x) : x)) as P3)
        const m: P3 = [mid[0], (va + vb) / 2, (wa + wb) / 2]
        if (!this.sees(n, m)) continue
        const own = this.col(c.snow && o.snow !== false && n[1] > 0.5 ? mix(col, '#f2f5fb', 0.85) : col, mid, this.lit(n))
        raw(c, `<path d="${path(([[u0, va, wa], [u1, va, wa], [u1, vb, wb], [u0, vb, wb]] as P3[]).map((p) => this.at(p)))} Z" fill="${own}" stroke="${own}" stroke-width="0.7"/>`)
      }
      if (o.ribs)
        for (let u = u0 + o.ribs[0]; u < u1 - 0.05; u += o.ribs[0]) {
          const pts: P3[] = []
          for (let i = 0; i <= N; i++) {
            const [w, v] = bow(i)
            if (this.sees([0, Math.max(0.05, v - v0), (w - mw) * (rise / hw)], [u, v, w])) pts.push([u, v, w])
          }
          if (pts.length > 1) this.lineNow(pts, o.ribs[1], 0.035)
        }
      raw(c, `<path d="${path(hull(ends.flat().map((p) => this.at(p))))} Z" fill="none" stroke="${inkC(c, z)}" stroke-width="${f(this.ink(mid, 0.8).sw)}" stroke-linejoin="round"/>`)
      for (const [u, n] of [[u0, -1], [u1, 1]] as const) {
        if (!this.sees([n, 0, 0], [u, v0, mw])) continue
        const q = this.face([u, v0, mw], [0, 0, n], [0, 1, 0], [n, 0, 0])
        q.shape(Array.from({ length: N + 1 }, (_, i): Pt => [(bow(i)[0] - mw) * n, bow(i)[1] - v0]), col)
        o.onEnd?.(q)
      }
      if (this.harm && !this.harm.stone) rags(this, this.harm, mid, Math.abs(this.axes[0][0]) * (u1 - u0) * 0.8 + 0.2, rise * 0.7)
    })
  }

  /** A pitched roof with its ridge along u (the ridge is `hip` shorter at each end). Rows of tiles on every slope. */
  gable(u0: number, u1: number, w0: number, w1: number, v0: number, rise: number, col: string, o: { hip?: number; rows?: number; end?: string; onEnd?: (k: Kit) => void } = {}): void {
    const mw = (w0 + w1) / 2
    const hip = o.hip ?? 0
    const [a, b]: [P3, P3] = [[u0 + hip, v0 + rise, mw], [u1 - hip, v0 + rise, mw]]
    const middle: P3 = [(u0 + u1) / 2, v0, mw]
    // Seen from below, its underside lies behind the walls and posts that carry it.
    this.add(middle, () => {
      if (this.world(a)[1] > this.c.cam.CH && this.sees([0, -1, 0], middle)) this.sheetNow([[u0, v0, w0], [u1, v0, w0], [u1, v0, w1], [u0, v0, w1]], shade(col, 0.42), 0.6)
    }, UNDERSIDE)
    this.add([(u0 + u1) / 2, v0 + rise / 2, mw], () => {
      const slopes: { pts: P3[]; n: P3; end?: boolean }[] = [
        { pts: [[u1, v0, w1], [u0, v0, w1], a, b], n: [0, (w1 - w0) / 2, rise] },
        { pts: [[u0, v0, w1], [u0, v0, w0], a], n: [-rise, hip, 0], end: !hip },
        { pts: [[u1, v0, w0], [u1, v0, w1], b], n: [rise, hip, 0], end: !hip },
        { pts: [[u0, v0, w0], [u1, v0, w0], b, a], n: [0, (w1 - w0) / 2, -rise] }
      ]
      const rows = o.rows ?? 4
      for (const { pts, n, end } of slopes) {
        if (!this.sees(unit(n), pts[0])) continue
        const h = this.harm
        if (h && !end && h.roof !== 'whole') {
          const p = pts.map((x) => this.at(x))
          const lit = this.col(this.c.snow ? mix(col, '#f2f5fb', 0.8) : col, pts[0], this.lit(unit(n)))
          this.harm = undefined
          holedRoof(this, h, p.length === 4 ? [p[0], p[1], p[2], p[3]] : [p[0], p[1], p[2], p[2]], lit, this.world(pts[0])[2], () => {
            this.sheetNow(pts, col, 0.8)
            const q = p.length === 4 ? p : [p[0], p[1], p[2], p[2]]
            for (let r = 1; r < (o.rows ?? 4); r++) {
              const t = r / (o.rows ?? 4)
              raw(this.c, `<path d="M${f(q[0][0] + (q[3][0] - q[0][0]) * t)},${f(q[0][1] + (q[3][1] - q[0][1]) * t)} L${f(q[1][0] + (q[2][0] - q[1][0]) * t)},${f(q[1][1] + (q[2][1] - q[1][1]) * t)}" fill="none" stroke="${shade(lit, 0.66)}" stroke-width="0.9"/>`)
            }
          })
          this.harm = h
          continue
        }
        this.sheetNow(pts, end && o.end ? o.end : col, 0.8)
        if (end) {
          if (o.onEnd) o.onEnd(this.face([pts[0][0], v0, mw], [0, 0, Math.sign(n[0])], [0, 1, 0], unit(n)))
          continue
        }
        if (this.c.snow) continue
        const [p0, p1, q1, q0] = pts.length === 4 ? pts : [pts[0], pts[1], pts[2], pts[2]]
        for (let r = 0; r < rows; r++) {
          const row = (t: number): [P3, P3] => [between(p0, q0, t), between(p1, q1, t)]
          const [l, h] = [row(r / rows), row((r + 0.92) / rows)]
          if (r) this.lineNow([l[0], l[1]], shade(col, 0.62), 0.02)
          const m = Math.max(3, Math.round(Math.hypot(...add(p1, p0, -1)) * 4.5))
          for (let i = 0; i < m; i++) this.lineNow([between(l[0], l[1], (i + (r % 2 ? 0.5 : 0.1)) / m), between(h[0], h[1], (i + (r % 2 ? 0.5 : 0.1)) / m)], shade(col, 0.72), 0.012)
        }
      }
    })
  }

  /** A wheel with spokes, its axle along `axle` (its own left to right unless told otherwise). */
  wheel(p: P3, r: number, col: string, axle: P3 = [0, 0, 1], thick = 0.08): void {
    const h = this.harm
    // One of them has come off and lies by it.
    if (h && !h.wheel && r > 0.18 && Math.abs(p[1] - r) < 0.12 && this.axes[1][1] > 0.8 && this.sees(axle[2] ? [0, 0, p[2] < 0 ? -1 : 1] : [1, 0, 0], p) && h.r() < 0.45 + h.much) {
      h.wheel = true
      this.harm = undefined
      const way = p[2] < 0 ? -1 : 1
      this.wheel([p[0] + (h.r() - 0.5) * r * 1.6, thick * 0.6 + 0.03, p[2] + way * r * 1.35], r, col, [0.12, 1, 0.1], thick)
      this.beam([p[0], p[1], p[2] - way * 0.12], [p[0], p[1], p[2] + way * 0.1], r * 0.2, shade(col, 0.8), 0.6)
      this.harm = h
      return
    }
    this.add(p, () => {
      const n = unit(axle)
      const { c } = this
      const near = this.sees(n, p) ? 1 : -1
      const [a, b] = [add(p, n, (-near * thick) / 2), add(p, n, (near * thick) / 2)]
      const at = (q: P3, rr: number): Pt[] => this.ring(q, n, rr, 26).map((x) => this.at(x))
      const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`
      const z = this.world(p)[2]
      const ink = inkC(c, z)
      const { sw } = this.ink(p, 0.7)
      const lit = this.lit([n[0] * near, n[1] * near, n[2] * near])
      const inner = r * 0.8
      // The tyre and its thickness, with the holes between the spokes left open.
      raw(c, `<path d="${path(hull([...at(a, r), ...at(b, r)]))} ${path(at(b, inner))}" fill-rule="evenodd" fill="${this.col('#3a2c22', p)}" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/>`)
      const e1 = unit(cross(n, [0, 1, 0]))
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * PI + 0.2
        const s: P3 = add([e1[0] * Math.cos(t), e1[1] * Math.cos(t), e1[2] * Math.cos(t)], [0, 1, 0], Math.sin(t))
        this.beamNow(add(b, s, -inner * 1.02), add(b, s, inner * 1.02), r * 0.085, col, 0.4)
      }
      raw(c, `<path d="${path(at(b, r * 0.97))} ${path(at(b, inner))}" fill-rule="evenodd" fill="${this.col(col, p, lit)}" stroke="${ink}" stroke-width="${f(sw * 0.7)}"/>`)
      this.tubeNow(b, add(b, n, near * thick * 0.8), r * 0.18, r * 0.15, shade(col, 0.9), { thin: 0.6, plain: true })
    })
  }

  /**
   * Limbs and bodies: rows of balls [place, radius] joined up, drawn as one shape with one outline. Each row has its own
   * colour; further ones come first.
   */
  flesh(rows: { balls: [P3, number][]; col: string }[], thin = 0.8): void {
    const all = rows.flatMap((q) => q.balls.map(([p]) => p))
    const mid = all.reduce((s, p) => add(s, p, 1 / all.length), [0, 0, 0] as P3)
    this.add(mid, () => this.fleshNow(rows, thin, mid))
  }
  fleshNow(rows: { balls: [P3, number][]; col: string }[], thin = 0.8, mid: P3 = rows[0].balls[0][0]): void {
    const z = this.world(mid)[2]
    const { sw } = this.ink(mid, thin)
    const ball = ([p, r]: [P3, number]): Pt[] => {
      const [x, y] = this.at(p)
      const R = r * this.k(p)
      return Array.from({ length: 14 }, (_, i): Pt => [x + Math.cos((i / 14) * 2 * PI) * R, y + Math.sin((i / 14) * 2 * PI) * R])
    }
    const drawn = rows
      .map((q) => ({ q, far: q.balls.reduce((s, [p]) => s + this.far(p), 0) / q.balls.length }))
      .sort((a, b) => b.far - a.far)
      .map(({ q }) => {
        const d = (q.balls.length > 1 ? q.balls.slice(1).map((b, i) => hull([...ball(q.balls[i]), ...ball(b)])) : [ball(q.balls[0])]).map((pts) => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`)
        return { d, fill: this.col(q.col, q.balls[0][0]) }
      })
    const ink = inkC(this.c, z)
    raw(this.c, `<g fill="${ink}" stroke="${ink}" stroke-width="${f(sw * 2)}" stroke-linejoin="round">${drawn.map((q) => `<path d="${q.d.join(' ')}"/>`).join('')}</g>`)
    for (const { d, fill } of drawn) raw(this.c, d.map((x) => `<path d="${x}" fill="${fill}" stroke="${fill}" stroke-width="0.6"/>`).join(''))
  }
}

/** Lying on its side: over which of its sides it fell, and how far its middle line then is above the ground. */
export interface Fall {
  to: 'left' | 'right' | 'front' | 'back'
  lift: number
}

function fallen([U, V, W]: Axes, fall?: Fall): Axes {
  if (!fall) return [U, V, W]
  const no = (a: P3): P3 => [-a[0], -a[1], -a[2]]
  switch (fall.to) {
    case 'right':
      return [no(V), U, W]
    case 'left':
      return [V, no(U), W]
    case 'front':
      return [U, no(W), V]
    default:
      return [U, W, no(V)]
  }
}

/** A thing with its foot at X, z (Y above the ground), turned `turn` radians. */
export function solid(c: Ctx, X: number, z: number, turn = 0, o: { Y?: number; fall?: Fall } = {}): Solid {
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  return new Solid(c, [X, (o.Y ?? 0) + (o.fall?.lift ?? 0), z], fallen([[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]], o.fall))
}

/** The soft shade under a thing: as wide and as deep as the ground it takes, turned. */
export function under(c: Ctx, X: number, z: number, turn: number, [a, b, n, d]: readonly number[], o = 0.2): void {
  const [cs, sn] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
  const [w, deep] = [(b - a) * cs + (d - n) * sn, (b - a) * sn + (d - n) * cs]
  const mid: P3 = [((a + b) / 2) * Math.cos(turn), 0, ((a + b) / 2) * Math.sin(turn)]
  if (deep < w * 0.7) return groundShadow(c, X + mid[0], z + mid[2], w * 0.95, o)
  if (c.shadows === 'none') return
  const k = c.shadows === 'long' ? 0.5 : 1
  const [x, y] = P(c, X + mid[0], 0, z + mid[2])
  const rz = (deep / 2) * k
  const high = Math.abs(P(c, 0, 0, Math.max(1.5, z + mid[2] - rz))[1] - P(c, 0, 0, z + mid[2] + rz)[1]) / 2
  raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((w / 1.8) * k * K(c, z + mid[2]))}" ry="${f(high * 1.15)}" fill="url(#under${c.id})" opacity="${Math.min(1, o * 2).toFixed(2)}"/>`)
}

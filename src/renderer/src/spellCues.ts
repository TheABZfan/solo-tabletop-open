import { Container, Graphics } from 'pixi.js'
import type { TokenView } from '../../shared/scene'
import { TELEPORT_MS, type StageCue } from '../../shared/stage'
import { parseCell } from '../../shared/grid'
import { sizeSquares, type TokenSize } from '../../shared/geometry'
import { CELL, MARGIN } from './mapDraw'
import { fireOrb, tongue } from './kineticFx'

/** An arc that starts a new stroke (no line from wherever the pen was). */
function arcOf(g: Graphics, x: number, y: number, r: number, a0: number, a1: number): Graphics {
  return g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r).arc(x, y, r, a0, a1)
}


/**
 * Teleports and spell creations on the battlemap. A teleport never slides: the token is pinned
 * where it stands, vanishes in its style (a ghostly dash, a violet door, a puff of smoke, silver
 * mist, a crack of light) and appears on the new square. Creations (Arcane Hand...) lunge, shove,
 * grasp, crush and raise their palm.
 */

type P = { x: number; y: number }

/** The parts of a map token sprite these cues move. */
export interface CueSprite {
  view: Container
  token: TokenView
  target: P
  /** Held in place by a spell cue: the map's easing leaves it alone. */
  pinned?: boolean
  fading?: boolean
}

export interface CueHost {
  sprite(id: string, waitMs?: number): Promise<CueSprite | null>
  /** Make a sprite for a token not on screen yet (invisible, at `cell`). */
  makeSprite(token: TokenView, cell: string): CueSprite
  /** The token as the map has it now (undefined: no longer on the map for the player). */
  onMap(id: string): TokenView | undefined
  /** Take a sprite away for good. */
  drop(id: string, s: CueSprite): void
  addEffect(life: number, view: Container, tick: (k: number) => void): Promise<void>
  shake(amount: number, ms: number): void
  /** Effects setting: false = only the jump itself, no flourish. */
  effectsOn(): boolean
}

const centreOf = (cell: string, size: string): P => {
  const c = parseCell(cell)
  const n = sizeSquares(size as TokenSize)
  return { x: MARGIN + c.col * CELL + (n * CELL) / 2, y: MARGIN + c.row * CELL + (n * CELL) / 2 }
}
const radiusOf = (size: string): number => (size === 'tiny' ? CELL * 0.25 : sizeSquares(size as TokenSize) * CELL * 0.42)
const ease = (k: number): number => 1 - (1 - k) ** 3
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Run a frame callback for `ms` (k from 0 to 1). */
function animateFor(host: CueHost, ms: number, tick: (k: number) => void): Promise<void> {
  const holder = new Container()
  return host.addEffect(Math.max(16, ms), holder, tick)
}

// ---------------------------------------------------------------- teleport

const STYLE_COLORS: Record<string, [number, number]> = {
  ghost: [0xbfe6ff, 0xffffff],
  door: [0x8a4dff, 0xe6d4ff],
  smoke: [0x6d6a66, 0xb8b2aa],
  mist: [0xcfd8e6, 0xffffff],
  flash: [0xfff0b0, 0xffffff],
  shadow: [0x14101c, 0x6a4c9a],
  leap: [0xb8a888, 0xe8dcc0],
  roots: [0x6b4a2a, 0x9ee07a]
}

/** The flourish where a creature leaves or arrives. */
function flourish(host: CueHost, style: string, at: P, r: number, ms: number, arriving: boolean): Promise<void> {
  if (!host.effectsOn()) return wait(ms * 0.3)
  const g = new Graphics()
  const [c1, c2] = STYLE_COLORS[style] ?? STYLE_COLORS.mist
  const seeds = Array.from({ length: 14 }, () => ({ a: Math.random() * Math.PI * 2, d: 0.3 + Math.random() * 0.9, s: 0.6 + Math.random() * 0.8 }))
  return host.addEffect(ms, g, (k) => {
    g.clear()
    switch (style) {
      case 'door': {
        // A tall oval rift of violet light opens, takes (or gives up) the creature, and seals.
        const open = k < 0.3 ? ease(k / 0.3) : k < 0.7 ? 1 : 1 - ease((k - 0.7) / 0.3)
        const h = r * 1.7 * open
        const w = r * 0.85 * open
        g.ellipse(at.x, at.y, w * 1.5, h * 1.25).fill({ color: c1, alpha: 0.12 * open })
        g.ellipse(at.x, at.y, w, h).fill({ color: 0x1a0830, alpha: 0.8 * open }).stroke({ color: c2, width: 3, alpha: open })
        g.ellipse(at.x, at.y, w * 0.8, h * 0.85).stroke({ color: c1, width: 2, alpha: 0.8 * open })
        for (const s of seeds.slice(0, 8)) {
          const ang = s.a + k * 4 * s.s
          g.circle(at.x + Math.cos(ang) * w * 1.1, at.y + Math.sin(ang) * h * 1.05, 2.2).fill({ color: c2, alpha: open })
        }
        break
      }
      case 'smoke': {
        // A puff of grey smoke that billows out and thins.
        for (const s of seeds) {
          const d = r * (0.2 + s.d * 1.1 * ease(k))
          const rr = r * (0.35 + 0.45 * s.s) * (0.6 + k)
          g.circle(at.x + Math.cos(s.a) * d, at.y + Math.sin(s.a) * d - k * r * 0.5, rr).fill({ color: s.s > 1 ? c2 : c1, alpha: 0.42 * (1 - k) })
        }
        if (k < 0.15) g.circle(at.x, at.y, r * 0.9).fill({ color: 0xfff3d0, alpha: 0.5 * (1 - k / 0.15) })
        break
      }
      case 'mist': {
        // Silver mist swirls in and out.
        const a = Math.sin(Math.PI * k)
        for (const s of seeds) {
          const ang = s.a + k * 2.5 * s.s
          const d = r * s.d * (arriving ? 1 - k * 0.5 : 0.5 + k * 0.5)
          g.ellipse(at.x + Math.cos(ang) * d, at.y + Math.sin(ang) * d * 0.6, r * 0.55 * s.s, r * 0.3 * s.s).fill({ color: c1, alpha: 0.3 * a })
        }
        break
      }
      case 'shadow': {
        // A pool of darkness spreads under the creature, inky wisps curl up, and it drains away.
        const open = k < 0.35 ? ease(k / 0.35) : k < 0.65 ? 1 : 1 - ease((k - 0.65) / 0.35)
        g.ellipse(at.x, at.y + r * 0.15, r * 1.45 * open, r * 0.95 * open).fill({ color: c1, alpha: 0.8 * open })
        g.ellipse(at.x, at.y + r * 0.15, r * 1.45 * open, r * 0.95 * open).stroke({ color: c2, width: 2, alpha: 0.5 * open })
        for (const s of seeds) {
          const d = r * s.d * 1.1 * open
          const up = (arriving ? 1 - k : k) * r * 1.2 * s.s
          const x = at.x + Math.cos(s.a) * d
          const y = at.y + r * 0.15 + Math.sin(s.a) * d * 0.6
          g.moveTo(x, y).quadraticCurveTo(x + Math.sin(k * 6 + s.a) * r * 0.25, y - up * 0.5, x + Math.cos(s.a * 3) * r * 0.15, y - up).stroke({ color: s.s > 1 ? c2 : c1, width: 3 * (1 - k * 0.5), alpha: 0.75 * open, cap: 'round' })
        }
        break
      }
      case 'roots': {
        // Spectral roots break out of the ground and close over the creature (or open to give it up), leaves glinting.
        const open = k < 0.4 ? ease(k / 0.4) : k < 0.6 ? 1 : 1 - ease((k - 0.6) / 0.4)
        g.circle(at.x, at.y, r * 1.3 * open).fill({ color: c2, alpha: 0.1 * open })
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + seeds[i].a * 0.2
          const L = r * (0.9 + seeds[i].d * 0.6) * open
          const x0 = at.x + Math.cos(a) * r * 1.4
          const y0 = at.y + Math.sin(a) * r * 1.4
          const bend = (i % 2 ? 1 : -1) * r * 0.5
          const tx = x0 + (at.x - x0) * (L / (r * 1.5))
          const ty = y0 + (at.y - y0) * (L / (r * 1.5))
          g.moveTo(x0, y0).quadraticCurveTo((x0 + tx) / 2 + Math.cos(a + 1.57) * bend, (y0 + ty) / 2 + Math.sin(a + 1.57) * bend, tx, ty).stroke({ color: c1, width: 5 * open + 1, alpha: 0.9 * open, cap: 'round' })
          g.circle(tx, ty, 2.4).fill({ color: c2, alpha: open })
        }
        break
      }
      case 'leap': {
        // Dust kicked up at take-off or landing, and a cracked ring on landing.
        for (const s of seeds) {
          const d = r * (0.5 + s.d * 1.2 * ease(k))
          g.circle(at.x + Math.cos(s.a) * d, at.y + Math.sin(s.a) * d * 0.7, r * 0.22 * s.s * (0.6 + k)).fill({ color: s.s > 1 ? c2 : c1, alpha: 0.45 * (1 - k) })
        }
        if (arriving) {
          g.circle(at.x, at.y, r * (0.8 + k * 0.9)).stroke({ color: c2, width: 5 * (1 - k) + 1, alpha: 0.8 * (1 - k) })
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + 0.4
            const L = r * (0.9 + 0.5 * Math.min(1, k * 3))
            g.moveTo(at.x + Math.cos(a) * r * 0.7, at.y + Math.sin(a) * r * 0.7).lineTo(at.x + Math.cos(a + 0.12) * L, at.y + Math.sin(a + 0.12) * L).stroke({ color: 0x2a2018, width: 2, alpha: 0.7 * (1 - k) })
          }
        }
        break
      }
      case 'flash': {
        g.circle(at.x, at.y, r * (0.6 + k * 1.4)).stroke({ color: c2, width: 6 * (1 - k) + 1, alpha: 1 - k })
        if (k < 0.3) g.circle(at.x, at.y, r * 1.1).fill({ color: c1, alpha: 0.7 * (1 - k / 0.3) })
        break
      }
      default: {
        // ghost: a pale shimmer where the step starts or ends.
        g.circle(at.x, at.y, r * (1 + k * 0.4)).stroke({ color: c1, width: 2, alpha: 0.6 * (1 - k) })
        for (const s of seeds.slice(0, 6)) {
          const d = r * (0.6 + s.d * k)
          g.circle(at.x + Math.cos(s.a) * d, at.y + Math.sin(s.a) * d, 1.8).fill({ color: c2, alpha: 0.8 * (1 - k) })
        }
      }
    }
  })
}

/** Hartwell's ghostly step: translucent for a split second, then a dash too fast to follow. */
async function ghostDash(host: CueHost, s: CueSprite, from: P, to: P, ms: number, showFrom: boolean, showTo: boolean): Promise<void> {
  const v = (): Container => s.view
  const fadeMs = ms * 0.28
  const dashMs = ms * 0.16
  const solidMs = ms * 0.32
  // Turn ghostly.
  if (showFrom) {
    void flourish(host, 'ghost', from, radiusOf(s.token.size), fadeMs + dashMs, false)
    await animateFor(host, fadeMs, (k) => {
      v().alpha = 1 - 0.68 * k
      v().tint = 0xbfe6ff
    })
  }
  // The dash: a streak of afterimages from one square to the other.
  const trail = new Graphics()
  const r = radiusOf(s.token.size)
  const col = parseInt((s.token.color || '#bfe6ff').replace('#', ''), 16) || 0xbfe6ff
  await host.addEffect(dashMs + ms * 0.24, trail, (k) => {
    trail.clear()
    const kk = Math.min(1, k * ((dashMs + ms * 0.24) / dashMs))
    const head = { x: from.x + (to.x - from.x) * ease(kk), y: from.y + (to.y - from.y) * ease(kk) }
    if (kk < 1) v().position.set(head.x, head.y)
    else v().position.set(to.x, to.y)
    v().alpha = (kk < 1 ? 0.32 : 0.32) * (showFrom || showTo ? 1 : 0)
    if (!host.effectsOn()) return
    const fade = kk < 1 ? 1 : 1 - (k - dashMs / (dashMs + ms * 0.24)) / (1 - dashMs / (dashMs + ms * 0.24))
    for (let i = 0; i < 6; i++) {
      const tk = Math.max(0, ease(kk) - i * 0.12)
      const p = { x: from.x + (to.x - from.x) * tk, y: from.y + (to.y - from.y) * tk }
      trail.circle(p.x, p.y, r * (1 - i * 0.08)).fill({ color: col, alpha: 0.14 * (1 - i / 6) * fade }).stroke({ color: 0xdff2ff, width: 1.2, alpha: 0.3 * (1 - i / 6) * fade })
    }
    trail.moveTo(from.x, from.y).lineTo(head.x, head.y).stroke({ color: 0xe8f6ff, width: r * 0.5, alpha: 0.12 * fade, cap: 'round' })
  })
  // Solid again on the far side.
  if (showTo) {
    void flourish(host, 'ghost', to, r, solidMs, true)
    await animateFor(host, solidMs, (k) => {
      v().alpha = 0.32 + 0.68 * k
      if (k >= 1) v().tint = 0xffffff
    })
  }
  v().tint = 0xffffff
}

const FIRE1 = 0xff6a1a
const FIRE2 = 0xffd25a

/**
 * Burning Jet: flame bursts from two jets behind the creature's shoulders, they flare, and it is dragged in a straight
 * line to the far square, the jets roaring behind it; a thin line of flame is left along the ground where it passed,
 * burning for a moment and dying down to a scorch that fades. The creature never vanishes.
 */
async function jetRush(host: CueHost, s: CueSprite, from: P, to: P, ms: number, showFrom: boolean, showTo: boolean): Promise<void> {
  const v = (): Container => s.view
  const r = radiusOf(s.token.size)
  const len = Math.hypot(to.x - from.x, to.y - from.y)
  const ux = len > 1 ? (to.x - from.x) / len : 0
  const uy = len > 1 ? (to.y - from.y) / len : -1
  const nx = -uy
  const ny = ux
  const igniteK = 0.22
  const rushK = 0.6
  const ease3 = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2)
  const posAt = (k: number): P => {
    const e = ease3(Math.max(0, Math.min(1, (k - igniteK) / (rushK - igniteK))))
    return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }
  }
  if (!host.effectsOn()) {
    // Effects off: only the rush itself.
    await animateFor(host, ms * 0.5, (k) => {
      const e = ease3(k)
      v().position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
      v().alpha = showFrom || showTo ? 1 : 0
    })
    v().position.set(to.x, to.y)
    return
  }
  const holder = new Container()
  const scorch = new Graphics()
  const fire = new Graphics()
  fire.blendMode = 'add'
  holder.addChild(scorch, fire)
  // The trail: points laid along the ground as it passes (when each was laid, 0..1 of the cue).
  const trail: { x: number; y: number; t: number; seed: number }[] = []
  const sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number; c: number }[] = []
  let last = 0
  let lastLaid: P | null = null
  const seen = (): number => (showFrom || showTo ? 1 : 0)
  await host.addEffect(ms, holder, (k) => {
    const dtMs = Math.max(0, (k - last) * ms)
    last = k
    scorch.clear()
    fire.clear()
    const t = k * ms
    const at = posAt(k)
    if (k <= rushK + 0.02) v().position.set(at.x, at.y)
    else v().position.set(to.x, to.y)
    v().alpha = seen()
    // Lay the trail behind it while it rushes (a point every few pixels).
    if (k > igniteK && k <= rushK + 0.01) {
      const tail = { x: at.x - ux * r * 0.55, y: at.y - uy * r * 0.55 }
      if (!lastLaid || Math.hypot(tail.x - lastLaid.x, tail.y - lastLaid.y) > CELL * 0.12) {
        trail.push({ x: tail.x, y: tail.y, t: k, seed: Math.random() * 10 })
        lastLaid = tail
      }
    }
    // The trail: a thin scorched line under thin licking flames that die down from the oldest end.
    const burnFor = 0.32
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]
      const b = trail[i]
      const age = (k - b.t) / burnFor
      const cool = Math.max(0, 1 - Math.max(0, k - rushK) / (1 - rushK))
      scorch.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0x1c0e06, width: CELL * 0.09, alpha: 0.4 * cool * seen(), cap: 'round' })
      if (age >= 1) continue
      const life = Math.sin(Math.PI * Math.min(1, Math.max(0, age) * 0.9 + 0.1))
      fire.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: FIRE1, width: CELL * 0.08 * life + 1, alpha: 0.7 * life * seen(), cap: 'round' })
      const flick = 0.6 + 0.4 * Math.sin(t / 38 + b.seed * 3)
      if (seen()) tongue(fire, b.x, b.y, CELL * 0.26 * life * flick, CELL * 0.045, FIRE1, FIRE2, life, Math.sin(t / 70 + b.seed) * 3)
    }
    // The two jets behind the shoulders: they sputter alight, flare, roar during the rush and cut off on arrival.
    const power = k < igniteK ? Math.min(1, (k / igniteK) * 1.2) * (0.55 + 0.45 * Math.abs(Math.sin(t / 30))) : k <= rushK ? 1 : Math.max(0, 1 - (k - rushK) / 0.08)
    if (power > 0 && seen()) {
      const L = r * (k < igniteK ? 0.9 + 0.6 * (k / igniteK) : 1.9) * power
      for (const side of [-1, 1]) {
        const o = { x: at.x - ux * r * 0.6 + nx * side * r * 0.36, y: at.y - uy * r * 0.6 + ny * side * r * 0.36 }
        const flick = 1 + Math.sin(t / 25 + side * 2) * 0.12
        const pts = (wMul: number, lMul: number): number[] => {
          const out: number[] = []
          const N = 8
          for (let i = 0; i <= N; i++) {
            const f = i / N
            const w = r * 0.17 * wMul * (0.55 + Math.sin(Math.PI * Math.min(1, f * 1.1)) * 0.9) * (1 - f * 0.55)
            out.push(o.x - ux * L * lMul * f * flick + nx * w, o.y - uy * L * lMul * f * flick + ny * w)
          }
          for (let i = N; i >= 0; i--) {
            const f = i / N
            const w = r * 0.17 * wMul * (0.55 + Math.sin(Math.PI * Math.min(1, f * 1.1)) * 0.9) * (1 - f * 0.55)
            out.push(o.x - ux * L * lMul * f * flick - nx * w, o.y - uy * L * lMul * f * flick - ny * w)
          }
          return out
        }
        fire.poly(pts(1.7, 1.15)).fill({ color: FIRE1, alpha: 0.35 * power })
        fire.poly(pts(1, 1)).fill({ color: FIRE1, alpha: 0.6 * power })
        fire.poly(pts(0.55, 0.7)).fill({ color: FIRE2, alpha: 0.85 * power })
        fire.poly(pts(0.25, 0.32)).fill({ color: 0xffffff, alpha: 0.85 * power })
        // Sparks thrown out of the jet's end.
        if (Math.random() < 0.9 * power) {
          const end = { x: o.x - ux * L, y: o.y - uy * L }
          const a = Math.atan2(-uy, -ux) + (Math.random() - 0.5) * 1.1
          const sp = 60 + Math.random() * 140
          sparks.push({ x: end.x, y: end.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 250 + Math.random() * 350, c: Math.random() < 0.5 ? FIRE2 : 0xffffff })
        }
      }
      // The heat glowing round it.
      fire.circle(at.x, at.y, r * 1.25).fill({ color: FIRE1, alpha: 0.1 * power })
    }
    // The ignition: a bright puff behind as the jets catch.
    if (k > igniteK * 0.6 && k < igniteK + 0.1 && seen()) {
      const pk = (k - igniteK * 0.6) / (igniteK * 0.4 + 0.1)
      fireOrb(fire, { x: from.x - ux * r * 0.9, y: from.y - uy * r * 0.9 }, r * 0.5 * Math.sin(Math.PI * pk), FIRE1, FIRE2, t, 0.8)
      scorch.circle(from.x - ux * r * 0.9, from.y - uy * r * 0.9, r * 0.8 * pk).fill({ color: 0x6a625c, alpha: 0.25 * (1 - pk) })
    }
    // Arrival: smoke curls off where the jets cut out.
    if (k > rushK && seen()) {
      const ak = Math.min(1, (k - rushK) / (1 - rushK))
      for (let i = 0; i < 4; i++) {
        const b = { x: to.x - ux * r * (0.8 + i * 0.25) + nx * (i % 2 ? 1 : -1) * r * 0.3, y: to.y - uy * r * (0.8 + i * 0.25) + ny * (i % 2 ? 1 : -1) * r * 0.3 }
        scorch.circle(b.x, b.y - ak * r * 0.9, r * (0.25 + ak * 0.45)).fill({ color: 0x5a5450, alpha: 0.3 * Math.sin(Math.PI * ak) })
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]
      p.age += dtMs
      if (p.age > p.life) {
        sparks.splice(i, 1)
        continue
      }
      const f = dtMs / 1000
      p.x += p.vx * f
      p.y += p.vy * f
      p.vx *= Math.pow(0.1, f)
      p.vy *= Math.pow(0.1, f)
      if (seen()) fire.circle(p.x, p.y - (p.age / p.life) * 6, 1.6).fill({ color: p.c, alpha: 0.9 * (1 - p.age / p.life) })
    }
  })
  v().position.set(to.x, to.y)
}

/** A great bound through the air (Step of the Wind, a giant's jump): crouch, sail in an arc that
 *  grows the token as it rises with its shadow left on the ground, and land in a burst of dust. */
async function leapArc(host: CueHost, s: CueSprite, from: P, to: P, ms: number, showFrom: boolean, showTo: boolean): Promise<void> {
  const v = (): Container => s.view
  const r = radiusOf(s.token.size)
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  const lift = Math.min(CELL * 2.2, CELL * 0.6 + dist * 0.35)
  const fx = host.effectsOn()
  const seen = showFrom || showTo ? 1 : 0
  if (showFrom && fx) void flourish(host, 'leap', from, r, ms * 0.35, false)
  const shadow = new Graphics()
  await host.addEffect(ms * 0.8, shadow, (k) => {
    // 0..0.15 crouch, 0.15..0.85 flight, 0.85..1 land.
    const f = Math.max(0, Math.min(1, (k - 0.15) / 0.7))
    const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2
    const gx = from.x + (to.x - from.x) * e
    const gy = from.y + (to.y - from.y) * e
    const h = Math.sin(Math.PI * f) * lift
    v().position.set(gx, gy - h)
    v().alpha = seen
    const crouch = k < 0.15 ? 1 - 0.1 * Math.sin((Math.PI * k) / 0.15) : k > 0.85 ? 1 - 0.08 * Math.sin((Math.PI * (k - 0.85)) / 0.15) : 1
    v().scale.set(crouch * (1 + 0.3 * (h / lift || 0)))
    shadow.clear()
    if (fx && seen && f > 0 && f < 1) {
      const sh = 1 - 0.5 * (h / lift)
      shadow.ellipse(gx, gy + r * 0.2, r * 0.9 * sh, r * 0.45 * sh).fill({ color: 0x000000, alpha: 0.35 * sh })
    }
  })
  v().position.set(to.x, to.y)
  v().scale.set(1)
  v().alpha = showTo ? 1 : 0
  if (showTo && fx) {
    host.shake(0.25, 200)
    await flourish(host, 'leap', to, r, ms * 0.3, true)
  }
}

/** One creature's jump (the caster, or someone carried along). */
async function jump(host: CueHost, s: CueSprite, style: string, from: P, to: P, ms: number, showFrom: boolean, showTo: boolean): Promise<void> {
  const v = (): Container => s.view
  const r = radiusOf(s.token.size)
  if (style === 'ghost') return ghostDash(host, s, from, to, ms, showFrom, showTo)
  if (style === 'jet') return jetRush(host, s, from, to, ms, showFrom, showTo)
  if (style === 'leap') return leapArc(host, s, from, to, ms, showFrom, showTo)
  const half = ms / 2
  // Leave: the flourish, the token shrinks or fades into it.
  if (showFrom) {
    void flourish(host, style, from, r, half * 1.05, false)
    await animateFor(host, half * 0.75, (k) => {
      const kk = style === 'door' || style === 'shadow' || style === 'roots' ? Math.max(0, (k - 0.3) / 0.7) : k
      v().alpha = 1 - kk
      v().scale.set(style === 'door' || style === 'shadow' ? 1 - 0.6 * kk : style === 'flash' ? 1 + 0.2 * kk : 1 - 0.15 * kk)
    })
  }
  v().alpha = 0
  v().scale.set(1)
  v().position.set(to.x, to.y)
  if (showFrom) await wait(half * 0.25)
  // Arrive.
  if (showTo) {
    void flourish(host, style, to, r, half * 1.05, true)
    await animateFor(host, half * 0.8, (k) => {
      const kk = style === 'door' || style === 'shadow' || style === 'roots' ? Math.min(1, k / 0.7) : style === 'smoke' ? Math.max(0, (k - 0.15) / 0.85) : k
      v().alpha = kk
      v().scale.set(style === 'door' || style === 'shadow' ? 0.4 + 0.6 * kk : 1)
    })
  }
  v().alpha = showTo ? 1 : 0
  v().scale.set(1)
}

export async function playTeleport(host: CueHost, cue: Extract<StageCue, { kind: 'teleport' }>, factor: number): Promise<void> {
  const ms = TELEPORT_MS[cue.style] * factor
  const one = async (tokenId: string, fromCell: string, toCell: string, token: TokenView | undefined, showFrom: boolean, showTo: boolean): Promise<void> => {
    let s = await host.sprite(tokenId, showFrom ? 600 : 0)
    if (!s && token) s = host.makeSprite(token, fromCell)
    if (!s) return
    const size = s.token.size
    const from = centreOf(fromCell, size)
    const to = centreOf(toCell, size)
    s.pinned = true
    s.fading = true
    s.view.position.set(from.x, from.y)
    if (!showFrom) s.view.alpha = 0
    try {
      await jump(host, s, cue.style, from, to, ms, showFrom, showTo)
    } finally {
      s.pinned = false
      s.fading = false
      s.view.tint = 0xffffff
      const still = host.onMap(tokenId)
      if (!still || !showTo) host.drop(tokenId, s)
      else {
        s.view.alpha = 1
        s.target = centreOf(still.cell, still.size)
        s.view.position.set(s.target.x, s.target.y)
      }
    }
  }
  const all = [one(cue.tokenId, cue.from, cue.to, cue.token, cue.showFrom, cue.showTo)]
  for (const c of cue.carry ?? []) {
    all.push(wait(120 * factor).then(() => one(c.tokenId, c.from, c.to, c.token, c.from !== c.to || !c.token, true)))
  }
  if (cue.style === 'door' && host.effectsOn()) host.shake(0.15, 250)
  await Promise.all(all)
}

// ---------------------------------------------------------------- creations

/** A spell's creation acts (or appears, or a Mirror Image duplicate bursts). */
export async function playCreation(host: CueHost, cue: Extract<StageCue, { kind: 'creation' }>, factor: number): Promise<void> {
  const s = await host.sprite(cue.tokenId, 1500)
  if (!s) return
  const base = { x: s.view.x, y: s.view.y }
  const r = radiusOf(s.token.size)
  const target = cue.at ? { x: MARGIN + cue.at.x * CELL, y: MARGIN + cue.at.y * CELL } : null
  const dir = target ? Math.atan2(target.y - base.y, target.x - base.x) : -Math.PI / 2
  const dist = target ? Math.hypot(target.x - base.x, target.y - base.y) : 0
  const v = (): Container => s.view
  const fxOn = host.effectsOn()
  const ring = (at: P, color: number, rr: number, ms: number, width = 5): Promise<void> => {
    if (!fxOn) return Promise.resolve()
    const g = new Graphics()
    return host.addEffect(ms, g, (k) => {
      g.clear()
      g.circle(at.x, at.y, rr * (0.4 + k)).stroke({ color, width: width * (1 - k) + 1, alpha: 1 - k })
    })
  }
  const motes = (at: P, color: number, n: number, ms: number, spread: number): Promise<void> => {
    if (!fxOn) return Promise.resolve()
    const g = new Graphics()
    const seeds = Array.from({ length: n }, () => ({ a: Math.random() * Math.PI * 2, s: 0.4 + Math.random() }))
    return host.addEffect(ms, g, (k) => {
      g.clear()
      for (const m of seeds) g.circle(at.x + Math.cos(m.a) * spread * k * m.s, at.y + Math.sin(m.a) * spread * k * m.s - k * 10, 2.2).fill({ color, alpha: 1 - k })
    })
  }
  s.pinned = true
  try {
    switch (cue.action) {
      case 'appear': {
        // It swells out of a burst of light.
        void ring(base, 0xd8ccff, r * 1.6, 700 * factor)
        void motes(base, 0xffffff, 18, 800 * factor, r * 1.4)
        await animateFor(host, 850 * factor, (k) => {
          const e = ease(Math.min(1, k / 0.7))
          v().alpha = Math.min(1, k * 2)
          v().scale.set(0.3 + 0.7 * e + Math.sin(Math.PI * Math.min(1, k / 0.7)) * 0.12)
        })
        break
      }
      case 'fist': {
        // Draw back, then drive at the target (glancing past it on a miss).
        const reach = Math.max(0, dist - r * 0.9)
        const side = cue.miss ? 0.45 : 0
        await animateFor(host, 820 * factor, (k) => {
          let d: number
          if (k < 0.25) d = -r * 0.25 * ease(k / 0.25)
          else if (k < 0.5) d = -r * 0.25 + (reach + r * 0.25) * ease((k - 0.25) / 0.25)
          else d = reach * (1 - ease((k - 0.5) / 0.5))
          const a = dir + (k > 0.25 && k < 0.75 ? side : 0)
          v().position.set(base.x + Math.cos(a) * d, base.y + Math.sin(a) * d)
          if (k > 0.48 && k < 0.52 && target) {
            if (!cue.miss) {
              void ring(target, 0xe6e0ff, r * 1.2, 450 * factor, 8)
              void motes(target, 0xbfb0ff, 16, 500 * factor, r * 1.3)
              host.shake(0.35, 220)
            } else void motes({ x: target.x + Math.cos(dir + 1.4) * r, y: target.y + Math.sin(dir + 1.4) * r }, 0x9a90c0, 6, 400 * factor, r * 0.6)
          }
        })
        break
      }
      case 'shove': {
        // A flat palm surges forward with a wave of force.
        const reach = Math.max(0, dist - r * 0.8)
        const g = new Graphics()
        await host.addEffect(820 * factor, g, (k) => {
          const d = k < 0.4 ? reach * ease(k / 0.4) : reach * (1 - ease((k - 0.4) / 0.6))
          v().position.set(base.x + Math.cos(dir) * d, base.y + Math.sin(dir) * d)
          g.clear()
          if (!fxOn || k < 0.3) return
          const kk = (k - 0.3) / 0.7
          for (let i = 0; i < 3; i++) {
            const rr = r * (0.8 + kk * 1.6 + i * 0.3)
            const cx = base.x + Math.cos(dir) * reach * 0.6
            const cy = base.y + Math.sin(dir) * reach * 0.6
            arcOf(g, cx, cy, rr, dir - 0.5, dir + 0.5).stroke({ color: 0xd8ccff, width: 3, alpha: (1 - kk) * (1 - i * 0.25) })
          }
        })
        break
      }
      case 'grasp': {
        // Reach over the target and close (it slips out on a save).
        const reach = Math.max(0, dist - r * 0.4)
        await animateFor(host, 820 * factor, (k) => {
          const d = k < 0.45 ? reach * ease(k / 0.45) : k < 0.7 ? reach : reach - (reach * 0.35) * ease((k - 0.7) / 0.3)
          v().position.set(base.x + Math.cos(dir) * d, base.y + Math.sin(dir) * d)
          v().scale.set(k > 0.45 && k < 0.7 ? 1 - 0.12 * Math.sin(Math.PI * ((k - 0.45) / 0.25)) : 1)
          if (k > 0.45 && k < 0.48 && target) {
            if (!cue.miss) void ring(target, 0xf2c94c, r * 0.9, 500 * factor, 4)
            else void motes(target, 0xc0c0c0, 8, 400 * factor, r * 0.8)
          }
        })
        break
      }
      case 'crush': {
        // Three hard squeezes with a crack of force each time.
        await animateFor(host, 1050 * factor, (k) => {
          const beat = (k * 3) % 1
          v().scale.set(1 - 0.14 * Math.sin(Math.PI * beat))
          v().position.set(base.x + (Math.random() - 0.5) * 3, base.y + (Math.random() - 0.5) * 3)
          if (beat > 0.45 && beat < 0.5) {
            void ring(target ?? base, 0xff9db0, r * 0.8, 300 * factor, 4)
            host.shake(0.2, 120)
          }
        })
        break
      }
      case 'interpose': {
        // Rise as a wall of force, the palm toward the threat.
        const g = new Graphics()
        await host.addEffect(820 * factor, g, (k) => {
          const e = ease(Math.min(1, k / 0.5))
          v().scale.set(1 + 0.18 * e - 0.08 * Math.max(0, (k - 0.5) / 0.5))
          g.clear()
          if (!fxOn) return
          const a = Math.sin(Math.PI * k)
          arcOf(g, base.x, base.y, r * 1.35, dir - 1, dir + 1).stroke({ color: 0xd8ccff, width: 6, alpha: 0.75 * a })
          arcOf(g, base.x, base.y, r * 1.5, dir - 0.8, dir + 0.8).stroke({ color: 0xffffff, width: 2, alpha: 0.6 * a })
        })
        break
      }
      case 'release': {
        void motes(base, 0xd8ccff, 12, 600 * factor, r * 1.2)
        await animateFor(host, 600 * factor, (k) => v().scale.set(1 + 0.12 * Math.sin(Math.PI * k)))
        break
      }
      case 'pop_image': {
        // One of the images shatters into motes beside the creature.
        const ang = Math.random() * Math.PI * 2
        const at = { x: base.x + Math.cos(ang) * r * 0.5, y: base.y + Math.sin(ang) * r * 0.5 }
        const g = new Graphics()
        const col = parseInt((s.token.color || '#b9d4ff').replace('#', ''), 16) || 0xb9d4ff
        void motes(at, 0xe8f2ff, 20, 600 * factor, r * 1.3)
        await host.addEffect(600 * factor, g, (k) => {
          g.clear()
          g.circle(at.x, at.y, r * (1 + k * 0.3)).fill({ color: col, alpha: 0.35 * (1 - k) }).stroke({ color: 0xffffff, width: 2, alpha: 1 - k })
        })
        break
      }
    }
  } finally {
    s.pinned = false
    if (!s.view.destroyed) {
      s.view.scale.set(1)
      s.view.alpha = 1
    }
  }
}

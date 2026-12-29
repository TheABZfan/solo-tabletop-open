import { Sprite, type Container, type Texture } from 'pixi.js'
import { DRAWN_IMPACT } from '../../shared/effectTiming'
import type { ResolvedEffect } from '../../shared/effects'
import { pictureSvg, type DrawnPart } from '../../shared/drawnShape'
import type { DrawnPicture } from '../../shared/signatureMoves'
import { smooth, svgCanvas } from './tokenTextures'
import { CELL } from './mapDraw'
import type { Paint } from './materials'

/** The pictures the GM drew for a signature move, and the ways they can move (signatureMoves.ts). */

type P = { x: number; y: number }

const PHASES = 8
/** One loop of a picture's own small motions, ms at normal speed. */
const LOOP_MS = 900
const cache = new Map<string, { frames: Texture[]; first: Promise<void>; all: Promise<void> }>()

function pictures(parts: DrawnPart[], squares: number): { frames: Texture[]; first: Promise<void>; all: Promise<void> } {
  const px = Math.min(640, Math.max(160, Math.round(squares * 110)))
  const key = `${px}:${JSON.stringify(parts)}`
  const had = cache.get(key)
  if (had) return had
  const frames: Texture[] = []
  const draw = async (i: number): Promise<void> => {
    frames.push(smooth(await svgCanvas(pictureSvg(parts, i / PHASES, (c) => c, px), px)))
  }
  const first = draw(0)
  const all = first.then(async () => {
    if (parts.some((p) => p.move)) for (let i = 1; i < PHASES; i++) await draw(i)
  })
  const made = { frames, first, all }
  all.catch((err) => {
    console.warn('drawn effect', err)
    cache.delete(key)
  })
  cache.set(key, made)
  if (cache.size > 40) {
    // The oldest goes; its pictures are freed once nothing can still be showing them.
    const [old, gone] = cache.entries().next().value!
    cache.delete(old)
    setTimeout(() => gone.frames.forEach((t) => t.destroy(true)), 15000)
  }
  return made
}

/** Get an effect's pictures ready: the first of each, or every one (`all`). */
export async function readyPictures(fxs: ResolvedEffect[], all = false): Promise<void> {
  await Promise.all(fxs.flatMap((fx) => (fx.drawn ? [pictures(fx.drawn.parts, fx.drawn.squares)[all ? 'all' : 'first'].catch(() => undefined)] : [])))
}

const clamp = (k: number): number => Math.max(0, Math.min(1, k))
const outCubic = (k: number): number => 1 - (1 - clamp(k)) ** 3
const inCubic = (k: number): number => clamp(k) ** 3
/** Out past the mark and back. */
const outBack = (k: number): number => {
  const x = clamp(k) - 1
  return 1 + 2.6 * x ** 3 + 1.6 * x ** 2
}

/** One copy of the picture at one moment. rot: radians, 0 as drawn (facing up). */
interface Pose {
  x: number
  y: number
  rot: number
  scale: number
  /** Squashed or stretched along its own length. */
  tall?: number
  /** Or this long from foot to top, in pixels. */
  long?: number
  alpha: number
  flip?: boolean
  floor?: boolean
}

/** Where every copy of the picture is at `k` (0 to 1) of its time. `from` and `to` in map pixels. */
export function drawnPoses(d: DrawnPicture, k: number, from: P, to: P, o: { count: number; radius: number; miss: boolean }): Pose[] {
  const hit = DRAWN_IMPACT[d.motion]
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)
  const way = dist > 1 ? Math.atan2(dy, dx) : -Math.PI / 2
  const u = { x: Math.cos(way), y: Math.sin(way) }
  const box = d.squares * CELL
  const base = (d.turn * Math.PI) / 180 + (d.aim ? way + Math.PI / 2 : 0)
  const turned = (kk: number): number => base + d.spin * Math.PI * 2 * kk
  const out: Pose[] = []
  const n = d.motion === 'close' || d.motion === 'sweep' || d.motion === 'rush' || d.motion === 'reach' ? 1 : o.count
  for (let i = 0; i < n; i++) {
    // Several copies set off one after another and stand spread out.
    const late = n > 1 ? (i / n) * Math.min(0.3, 0.07 * n) : 0
    const kk = (k - late) / (1 - late)
    if (kk <= 0) continue
    const fade = 1 - clamp((kk - 0.78) / 0.22)
    const spreadR = n > 1 && d.motion !== 'fly' && d.motion !== 'circle' ? (o.radius || box * 0.55) * Math.sqrt((i + 0.35) / n) : 0
    const spreadA = i * 2.4 + 0.6
    const at = { x: to.x + Math.cos(spreadA) * spreadR, y: to.y + Math.sin(spreadA) * spreadR }
    const before = clamp(kk / hit)
    const after = clamp((kk - hit) / (1 - hit))
    switch (d.motion) {
      case 'fly': {
        const side = n > 1 ? (i - (n - 1) / 2) * Math.min(0.5, 1.6 / n) * box : 0
        // Spread on the way, together at the target.
        const pos = (t: number): P => {
          const bow = Math.sin(Math.PI * Math.min(1, t)) * side
          return { x: from.x + dx * t - u.y * bow, y: from.y + dy * t + u.x * bow }
        }
        const t = 0.25 * before + 0.75 * before * before
        if (after <= 0) {
          for (let j = 3; j >= 1; j--) {
            const tt = t - j * 0.05
            if (tt > 0) out.push({ ...pos(tt), rot: turned(tt), scale: 1 - j * 0.06, alpha: 0.3 - j * 0.07 })
          }
          out.push({ ...pos(t), rot: turned(t), scale: 0.7 + 0.3 * clamp(before * 4), alpha: clamp(before * 8) })
        } else out.push({ ...pos(1), rot: turned(1), scale: o.miss ? 1 - after * 0.3 : 1 + after * 0.12, alpha: o.miss ? (1 - after) ** 1.5 : 1 - after ** 2.5 })
        break
      }
      case 'rush': {
        // Through the target and out the other side.
        const run = Math.max(CELL * 2.2, dist)
        const t = kk < hit ? inCubic(before) * 0.35 + before * 0.65 : 1 + outCubic(after)
        const pos = (tt: number): P => ({ x: to.x + u.x * run * (tt - 1), y: to.y + u.y * run * (tt - 1) })
        const seen = clamp(kk * 7) * (1 - clamp((kk - 0.62) / 0.38))
        for (let j = 4; j >= 1; j--) out.push({ ...pos(t - j * 0.09), rot: turned(kk), scale: 1, alpha: seen * (0.34 - j * 0.07) })
        out.push({ ...pos(t), rot: turned(kk), scale: 1, tall: 1.06, alpha: seen })
        break
      }
      case 'drop': {
        const fall = inCubic(before)
        const bounce = after > 0 ? Math.sin(Math.min(1, after * 5) * Math.PI) * 0.12 : 0
        out.push({ ...at, y: at.y - (1 - fall) * CELL * 1.4, rot: turned(fall), scale: 1 + (1 - fall) * 0.8 + bounce, alpha: clamp(before * 3) * fade })
        break
      }
      case 'rise': {
        const up = outBack(before)
        out.push({ ...at, y: at.y + (1 - up) * box * 0.18, rot: turned(kk), scale: Math.max(0.05, 0.25 + 0.75 * up), alpha: clamp(before * 3.5) * fade })
        break
      }
      case 'sweep': {
        const reach = Math.max(box * 0.3, Math.min(dist, CELL * 1.1 + box * 0.5))
        const pivot = { x: to.x - u.x * reach, y: to.y - u.y * reach }
        const swing = (t: number): number => (kk < hit ? -1.25 + 1.25 * inCubic(t) : 1.05 * outCubic(t))
        const pos = (a: number): P => ({ x: pivot.x + Math.cos(way + a) * reach, y: pivot.y + Math.sin(way + a) * reach })
        const a = swing(kk < hit ? before : after)
        const seen = clamp(kk * 8) * (1 - clamp((kk - 0.6) / 0.4))
        for (let j = 6; j >= 1; j--) {
          const b = Math.max(-1.25, a - j * 0.13 * clamp(before * 1.4))
          out.push({ ...pos(b), rot: turned(0) + b, scale: 1, alpha: seen * (0.36 - j * 0.05) })
        }
        out.push({ ...pos(a), rot: turned(0) + a, scale: 1, alpha: seen })
        break
      }
      case 'close': {
        // Two halves, left and right of the way it comes: their tops meet on the target.
        const shut = kk < hit ? inCubic(before) : 1
        const gap = box * (0.41 + 0.75 * (1 - shut) + 0.12 * Math.sin(Math.min(1, after * 4) * Math.PI) + 0.25 * clamp((kk - 0.75) / 0.25))
        const half = (d.turn * Math.PI) / 180
        for (const s of [-1, 1])
          out.push({ x: to.x - u.y * gap * s, y: to.y + u.x * gap * s, rot: way + (s > 0 ? 0 : Math.PI) + (s > 0 ? half : -half) + (1 - shut) * 0.35 * s, scale: 1, flip: s < 0, alpha: clamp(before * 4) * fade })
        break
      }
      case 'bloom': {
        const open = kk < hit ? outBack(before) : 1 + after * 0.14
        out.push({ ...at, rot: turned(kk), scale: Math.max(0.05, open), alpha: clamp(before * 3) * (1 - after ** 2) })
        break
      }
      case 'ripple': {
        // A ring running outward: as wide as it gets by its end.
        out.push({ ...at, rot: turned(kk), scale: Math.max(0.03, 1 - (1 - kk) ** 1.8), alpha: clamp(kk * 10) * (1 - kk ** 2.2) })
        break
      }
      case 'reach': {
        // One end stays with the caster, the other shoots out to the target and draws back.
        const far = kk < hit ? before * before : after < 0.45 ? 1 : 1 - inCubic((after - 0.45) / 0.55) * 0.75
        const foot = CELL * 0.35
        const long = Math.max(CELL * 0.3, (Math.max(dist, CELL) - foot) * far)
        out.push({ x: from.x + u.x * (foot + long / 2), y: from.y + u.y * (foot + long / 2), rot: turned(0), scale: 1, long, alpha: clamp(before * 6) * (1 - clamp((after - 0.85) / 0.15)) })
        break
      }
      case 'stamp': {
        out.push({ ...at, rot: turned(kk), scale: 0.86 + 0.14 * outCubic(before), alpha: outCubic(before) * fade, floor: true })
        break
      }
      case 'circle': {
        const R = o.radius || CELL * 0.9 + box * 0.35
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + kk * Math.PI * 2.4
        const seen = clamp(k * 6) * (1 - clamp((k - 0.8) / 0.2))
        for (let j = 2; j >= 1; j--) out.push({ x: to.x + Math.cos(a - j * 0.14) * R, y: to.y + Math.sin(a - j * 0.14) * R, rot: turned(kk) + a + Math.PI / 2 - j * 0.14, scale: 1, alpha: seen * (0.3 - j * 0.1) })
        out.push({ x: to.x + Math.cos(a) * R, y: to.y + Math.sin(a) * R, rot: turned(kk) + a + Math.PI / 2, scale: 0.6 + 0.4 * clamp(k * 5), alpha: seen })
        break
      }
    }
  }
  return out
}

/** Draws one drawn part of a move, frame by frame, in the effect's own layers. */
export class DrawnFx {
  private sprites: Sprite[] = []
  private frames: Texture[]
  private struck = false

  constructor(
    private fx: ResolvedEffect,
    private from: P,
    private to: P,
    private layers: { air: Container; floor: Container; paint: Paint },
    private c1: number,
    private c2: number
  ) {
    this.frames = pictures(fx.drawn!.parts, fx.drawn!.squares).frames
  }

  /** `k`: how far along; `ms`: how long it has played at normal speed. `land` runs once, as it strikes. */
  frame(k: number, ms: number, land: () => void): void {
    const { fx, to, c1, c2 } = this
    const d = fx.drawn!
    const { paint } = this.layers
    const wide = fx.wide ? fx.radius * CELL : 0
    const poses = this.frames.length ? drawnPoses(d, k, this.from, to, { count: fx.count, radius: wide, miss: !!fx.miss }) : []
    const texture = this.frames[Math.floor((ms / LOOP_MS) * PHASES) % this.frames.length]
    const box = d.squares * CELL
    poses.forEach((p, i) => {
      let s = this.sprites[i]
      if (!s) {
        s = new Sprite()
        s.anchor.set(0.5)
        s.blendMode = d.ghost ? 'add' : 'normal'
        this.sprites.push(s)
        if (p.floor) this.layers.floor.addChild(s)
        else this.layers.air.addChild(s)
      }
      s.texture = texture
      s.visible = p.alpha > 0.005
      const size = (box * p.scale) / texture.width
      s.scale.set(size * (p.flip ? -1 : 1), p.long ? p.long / texture.height : size * (p.tall ?? 1))
      s.position.set(p.x, p.y)
      s.rotation = p.rot
      s.alpha = Math.min(1, p.alpha) * (d.ghost ? 0.85 : 1)
    })
    for (let i = poses.length; i < this.sprites.length; i++) this.sprites[i].visible = false
    const main = poses[poses.length - 1]
    const hit = DRAWN_IMPACT[d.motion]
    // Something falling throws its shadow first.
    if (d.motion === 'drop' && k < hit) for (const p of poses) paint.glow('floor', { x: p.x, y: to.y + (p.y - to.y) }, box * 0.5, c1, 0.25 * (k / hit) * fx.glow)
    if (main && fx.glow > 0 && !main.long) {
      // A big picture spreads its light thin, or it would bleach everything under it.
      const lit = Math.min(1, main.alpha) * 0.3 * Math.min(1.5, fx.glow) * Math.min(1, 2.5 / d.squares)
      paint.glow('floor', main, box * 0.75, c1, lit)
      if (d.ghost) paint.glow('air', main, box * 0.55, c1, lit * 0.6)
    }
    if (k < hit) return
    if (!this.struck) {
      this.struck = true
      land()
    }
    if (!fx.impact || fx.miss || ['stamp', 'circle', 'ripple'].includes(d.motion)) return
    const kk = Math.min(1, (k - hit) / 0.32)
    if (kk >= 1) return
    const r = wide || Math.max(CELL * 0.7, box * 0.5)
    paint.glow('floor', to, r * (1 + kk), c1, 0.6 * (1 - kk) * fx.glow)
    paint.glow('air', to, r * 0.55, c2, 0.55 * (1 - kk) ** 3 * Math.min(1, fx.glow))
    if (d.motion !== 'bloom' || wide) paint.bit('air', 'ring', to, r * 2.1 * outCubic(kk), r * 2.1 * outCubic(kk), 0, c2, 0.4 * (1 - kk))
  }
}

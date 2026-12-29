import { Container, Graphics } from 'pixi.js'
import { STRIKE_HOP_MS, effectDuration, windupMs, type ResolvedEffect } from '../../shared/effects'
import { bindBands, bandPoint, curvePoint, drawChain, drawChainCurve } from './chainLinks'
import { parseCell } from '../../shared/grid'
import { CELL, MARGIN } from './mapDraw'
import { weaponHit } from './weaponHits'
import { kineticFx } from './kineticFx'
import { martialFx } from './martialFx'
import { arcaneFx } from './arcaneFx'
import { bardicFx } from './bardicFx'
import { featureFx } from './featureFx'
import { livingMaterial, type LivingMaterial } from '../../shared/materials'
import { bolt, crawl } from './bolts'
import { Paint } from './materials'
import { DrawnFx, readyPictures } from './drawnFx'
import { impactMs } from '../../shared/effectTiming'
import type { FloorName, Shape } from './materialShaders'
import type { BitName, BodyLook, PaintLayers } from './painter'

/** A flickering tongue of flame standing on (x, y), `h` tall. `seed` keeps each tongue moving on its own. */
function flame(o: Living, x: number, y: number, h: number, w: number, seed: number): void {
  if (h <= 2) return
  const hh = h * (0.9 + 0.2 * Math.sin((o.t * 1000 + seed) / 60)) * 0.62
  const ww = Math.max(w * 1.7, hh * 0.42)
  o.body('air', 'comet', { x, y: y - hh * 0.62 }, hh, ww, Math.PI / 2 + Math.sin((o.t * 1000 + seed * 3) / 190) * 0.14, { k: 0, seed: seed % 97 })
}

/** An arc that starts a new stroke (no line from wherever the pen was). */
function arcOf(g: Graphics, x: number, y: number, r: number, a0: number, a1: number): Graphics {
  return g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r).arc(x, y, r, a0, a1)
}


/**
 * Draws spell and attack effects from their recipes: projectile, beam, cone, burst and the rest. Two layers: the
 * floor, under the creatures (circles, pools, cracks, scorch marks), and the air, over them (everything else).
 */

type P = { x: number; y: number }
type Emit = (at: P, n: number, speed: number, dir?: { x: number; y: number; spread: number }) => void

/** An effect's material at this moment, ready to be drawn in any shape. */
interface Living {
  m: LivingMaterial
  /** Seconds since the effect began. */
  t: number
  c1: number
  c2: number
  paint: Paint
  body: (layer: keyof PaintLayers, shape: Shape, at: P, rx: number, ry: number, rot: number, look: Partial<BodyLook> & { k: number }) => void
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  color: number
  /** Its own number: which picture, how it turns. */
  v: number
}

const hex = (c: string): number => parseInt(c.replace('#', ''), 16) || 0xffffff
const px = (p: P): P => ({ x: MARGIN + p.x * CELL, y: MARGIN + p.y * CELL })

const EASE: Record<string, (t: number) => number> = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
}

function mix(a: number, b: number, k: number): number {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl)
}

/** A mark left on the ground by a big spell (scorch, frost, blight); fades over a few seconds. */
interface Mark {
  view: Container
  paint: Paint
  age: number
  life: number
  draw: (paint: Paint, age: number) => void
}

/** What each material leaves on the floor. */
const LEAVES: Record<LivingMaterial, FloorName> = { fire: 'scorch', lightning: 'scorch', shadow: 'scorch', cloud: 'scorch', frost: 'rime', water: 'wet', holy: 'halo', force: 'halo', wind: 'halo' }

/** An area effect's outlines (what the walls leave of it) as a mask. */
function maskOf(clip: P[][]): Graphics {
  const g = new Graphics()
  for (const poly of clip) if (poly.length > 2) g.poly(poly.flatMap((p) => [MARGIN + p.x * CELL, MARGIN + p.y * CELL])).fill(0xffffff)
  return g
}

/** What an effect runs by: the screen's own frames, or a film's (moveFilm.ts), stepped by hand. */
export interface FxClock {
  now(): number
  next(frame: () => void): number
  cancel(id: number): void
}
const SCREEN_CLOCK: FxClock = { now: () => performance.now(), next: (f) => requestAnimationFrame(f), cancel: (id) => cancelAnimationFrame(id) }

export class SpellFx {
  private running = new Set<() => void>()
  private marks: Mark[] = []
  /** 1 = full, lower = gentler shake and flashes. */
  intensity = 1
  private heldUntil = 0
  private stops = 0

  constructor(
    private floor: Container,
    private air: Container,
    private shakeMap: (amount: number, ms: number) => void,
    /** Flash the whole map (big spells). */
    private flashMap: (color: number, strength: number, ms: number) => void = () => undefined,
    /** Dim the map and everyone on it while something bright goes off (big spells). */
    private dimMap: (strength: number, ms: number) => void = () => undefined,
    private clock: FxClock = SCREEN_CLOCK
  ) {}

  /** Told when a spell goes off (after its wind-up and its flight): the light it throws on the room. */
  shine: ((fx: ResolvedEffect, ms: number) => void) | null = null

  private shake(amount: number, ms: number): void {
    if (amount > 0) this.shakeMap(Math.min(1.6, amount * this.intensity), ms)
  }

  /** Everything stops dead for a moment (a critical hit lands). */
  hold(ms: number): void {
    this.heldUntil = this.clock.now() + ms
  }

  get held(): boolean {
    return this.clock.now() < this.heldUntil
  }

  /** Fade the ground marks (called every frame by the map). */
  tick(dtMs: number): void {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]
      m.age += dtMs
      const k = m.age / m.life
      if (k >= 1) {
        this.dropMark(i)
        continue
      }
      m.paint.begin()
      m.draw(m.paint, m.age)
      m.paint.end()
      m.view.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4
    }
  }

  private dropMark(i: number): void {
    const [m] = this.marks.splice(i, 1)
    m.paint.destroy()
    m.view.destroy({ children: true })
  }

  /** What a big spell leaves on the floor: charred ground that cools, rime, wet stone, a lingering shine. */
  private mark(at: P, r: number, m: LivingMaterial, c1: number, c2: number, clip?: P[][], cone?: number): void {
    if (this.marks.length > 30) this.dropMark(0)
    const view = new Container()
    const inner = new Container()
    view.addChild(inner)
    if (clip) {
      const mask = maskOf(clip)
      view.addChild(mask)
      inner.mask = mask
    }
    const seed = Math.random() * 90
    const life = 5000
    const cools = m === 'fire' ? 2600 : m === 'lightning' ? 900 : m === 'shadow' || m === 'cloud' ? 0 : life
    // Under whatever is playing now.
    this.floor.addChildAt(view, 0)
    this.marks.push({
      view,
      paint: new Paint({ floor: inner, air: inner, sky: inner }, CELL),
      age: 0,
      life,
      draw: (paint, age) => paint.ground(LEAVES[m], at, r * 1.12, { k: 0, t: age / 1000, x: cools ? Math.max(0, 1 - age / cools) : 0, alpha: Math.min(1, age / 220) * (cone === undefined ? 1 : 0.7), c1, c2, seed }, cone)
    })
  }

  /** Play every part of a signature move, each at its own moment. */
  async playAll(parts: { fx: ResolvedEffect; start: number }[], factor = 1): Promise<void> {
    await Promise.race([readyPictures(parts.map((p) => p.fx)), new Promise((r) => setTimeout(r, 400))])
    const { stops } = this
    await Promise.all(parts.map(async (p) => {
      if (p.start) await this.after(p.start * factor)
      if (stops === this.stops) await this.play(p.fx, factor)
    }))
  }

  /** Wait on this clock; Skip ends it. */
  private after(ms: number): Promise<void> {
    const { clock } = this
    const end = clock.now() + ms
    return new Promise((resolve) => {
      let id = 0
      const done = (): void => {
        this.running.delete(done)
        clock.cancel(id)
        resolve()
      }
      const look = (): void => {
        if (clock.now() >= end) done()
        else id = clock.next(look)
      }
      this.running.add(done)
      look()
    })
  }

  /** Finish every effect at once (Skip). */
  stopAll(): void {
    this.stops++
    for (const s of [...this.running]) s()
  }

  /** Play one effect. `factor` stretches or shortens it (GM pace). Resolves when it has finished. */
  play(fx: ResolvedEffect, factor = 1): Promise<void> {
    const total = Math.max(120, effectDuration(fx) * factor)
    const windMs = windupMs(fx) * factor
    const power = fx.power ?? 1
    // Over the creatures: smoke and solid things, then light; skyG is what falls from above (walls don't cut it).
    const glowG = new Graphics()
    glowG.blendMode = 'add'
    const smokeG = new Graphics()
    const skyG = new Graphics()
    skyG.blendMode = 'add'
    const over = new Container()
    const solids = new Container()
    over.addChild(solids, smokeG, glowG)
    // On the floor, under them.
    const areaG = new Graphics()
    const floorG = new Graphics()
    const floorGlow = new Graphics()
    floorGlow.blendMode = 'add'
    const under = new Container()
    under.addChild(floorG, floorGlow)
    const drawn = [glowG, smokeG, skyG, areaG, floorG, floorGlow]
    const low = new Container()
    low.addChild(areaG, under)
    const high = new Container()
    const above = new Container()
    above.addChild(skyG)
    high.addChild(over, above)
    this.floor.addChild(low)
    this.air.addChild(high)
    const paint = new Paint({ floor: under, air: over, sky: above }, CELL)
    // An area effect near walls: once it has gone off, it is drawn only where the walls let it reach.
    const cut = fx.clip ? [over, under].map((part) => ({ part, mask: maskOf(fx.clip!) })) : []
    let clipped = false
    const clipNow = (): void => {
      if (clipped) return
      clipped = true
      for (const { part, mask } of cut) {
        ;(part === over ? high : low).addChild(mask)
        part.mask = mask
      }
    }
    const c1 = hex(fx.color)
    const c2 = hex(fx.color2)
    const parts: Particle[] = []
    const material = livingMaterial(fx)
    const seed = Math.random() * 90
    const living: Living | null = material
      ? { m: material, t: 0, c1, c2, paint, body: (layer, shape, at, rx, ry, rot, look) => paint.body(layer, shape, material, at, rx, ry, rot, { t: living!.t, c1, c2, seed, ...look }) }
      : null
    const smoke = fx.particles === 'smoke'
    const ease = EASE[fx.easing] ?? EASE.linear
    const from = px(fx.from)
    const to = px(fx.to)
    const size = fx.size
    let shook = false
    const trails: P[][] = Array.from({ length: fx.count }, () => [])
    const travelMs = fx.travel ? (250 + Math.min(30, Math.hypot(fx.to.x - fx.from.x, fx.to.y - fx.from.y)) * 45) * factor : 0
    const mainMs = Math.max(100, fx.duration * factor)

    const emit = (at: P, n: number, speed: number, dir?: { x: number; y: number; spread: number }): void => {
      if (fx.particles === 'none') return
      for (let i = 0; i < n && parts.length < Math.max(20, fx.particleCount * 2); i++) {
        let a = Math.random() * Math.PI * 2
        if (dir) a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * dir.spread
        const s = speed * (0.4 + Math.random() * 0.8)
        let vx = Math.cos(a) * s
        let vy = Math.sin(a) * s
        if (fx.rise || fx.particles === 'embers' || fx.particles === 'motes' || smoke) vy -= speed * 0.35
        if (fx.particles === 'drops') vy += speed * 0.2
        if (fx.particles === 'feathers') {
          vx *= 0.35
          vy = Math.abs(vy) * 0.25 + speed * 0.12
        }
        parts.push({
          x: at.x,
          y: at.y,
          vx,
          vy,
          age: 0,
          life: (smoke ? 900 : fx.particles === 'sparks' ? 350 : fx.particles === 'feathers' || fx.particles === 'runes' ? 1100 : 650) * (0.6 + Math.random() * 0.8) * Math.max(0.6, factor),
          size: (smoke ? 10 : fx.particles === 'sparks' ? 1.6 : 2.6) * size * (0.6 + Math.random() * 0.8),
          color: Math.random() < 0.5 ? c1 : c2,
          v: Math.random()
        })
      }
    }

    const drawParticles = (dt: number): void => {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.age += dt
        if (p.age >= p.life) {
          parts.splice(i, 1)
          continue
        }
        const k = p.age / p.life
        p.x += (p.vx * dt) / 1000
        p.y += (p.vy * dt) / 1000
        p.vx *= 0.985
        p.vy *= 0.985
        const alpha = (1 - k * k) * Math.min(1, p.age / 50)
        const way = Math.atan2(p.vy, p.vx)
        const speed = Math.hypot(p.vx, p.vy)
        switch (fx.particles) {
          case 'sparks':
            paint.bit('air', 'spark', p, p.size * 4 + speed * 0.09, p.size * 3.4, way, mix(p.color, 0xffffff, 0.35), alpha)
            break
          case 'frost':
            paint.bit('air', 'shard', p, p.size * (3.4 + p.v * 3), p.size * (2.2 + p.v), p.v * 6.3 + p.age * (p.v - 0.5) * 0.008, mix(p.color, 0xffffff, 0.45), alpha, false)
            if (p.v > 0.6) paint.bit('air', 'spark', p, p.size * 3, p.size * 3, 0, p.color, alpha * (0.5 + 0.5 * Math.sin(p.age / 50 + p.v * 30)))
            break
          case 'smoke':
            paint.bit('air', 'puff', p, p.size * (4.2 + k * 6), p.size * (4.2 + k * 6), p.v * 6.3 + p.age * (p.v - 0.5) * 0.0012, material === 'shadow' ? mix(p.color, 0x000000, 0.72) : mix(p.color, 0x555555, 0.35), alpha * 0.62, false)
            break
          case 'leaves':
            paint.bit('air', 'leaf', p, p.size * 5.4, p.size * 3.6, p.v * 6.3 + p.age * (p.v - 0.5) * 0.012, p.color, Math.min(1, alpha * 1.3), false)
            break
          case 'feathers':
            // Soft feathers that rock as they drift down.
            paint.bit('air', 'feather', p, p.size * 6.5, p.size * 6.5, Math.sin(p.age / 180 + p.v * 9) * 0.8 + p.v * 3, mix(p.color, 0xffffff, 0.5), Math.min(1, alpha * 1.2), false)
            break
          case 'runes':
            paint.bit('air', `rune${Math.floor(p.v * 5)}` as BitName, p, p.size * 5.6, p.size * 5.6, (p.v - 0.5) * 0.9, p.color, alpha)
            break
          case 'drops':
            paint.bit('air', 'drop', p, p.size * 2.6 + speed * 0.04, p.size * 2.4, way, mix(p.color, 0xffffff, 0.25), Math.min(1, alpha * 1.2), false)
            break
          default: {
            const z = p.size * (fx.particles === 'motes' ? 5 + Math.sin(p.age / 60 + p.v * 9) * 1.4 : 4.4 - k * 2)
            paint.bit('air', 'spark', p, z + speed * 0.035, z, way, p.color, alpha)
          }
        }
      }
    }

    /** The head of a shot, flying along `way` with its tail behind it. */
    const orb = (at: P, r: number, way = 0, n = 0): void => {
      paint.glow('floor', at, r * 9, c1, 0.3 * Math.min(1.4, fx.glow))
      if (!living) {
        glowG.circle(at.x, at.y, r).fill({ color: c2 })
        return
      }
      const h = r * 4
      const w = h * 2.3
      paint.glow('air', at, r * 5.5, c1, 0.42 * Math.min(1.3, fx.glow))
      living.body('air', 'comet', { x: at.x - Math.cos(way) * w * 0.62, y: at.y - Math.sin(way) * w * 0.62 }, w, h, way, { k: 0, seed: seed + n * 7 })
      if (material !== 'shadow') paint.glow('air', at, r * 1.7, mix(c2, 0xffffff, 0.5), 0.85)
    }

    const shade = (k: number): void => {
      if (!fx.area?.length) return
      const a = Math.sin(Math.PI * Math.min(1, k)) * 0.3
      for (const ref of fx.area) {
        try {
          const c = parseCell(ref)
          areaG.rect(MARGIN + c.col * CELL + 2, MARGIN + c.row * CELL + 2, CELL - 4, CELL - 4).fill({ color: c1, alpha: a })
        } catch {
          // skip
        }
      }
    }

    // Big spells: a flash over the map, a shockwave ring and a mark on the ground.
    const rings: { at: P; r: number; age: number; life: number; color: number }[] = []
    const boomed = new Set<string>()
    const boom = (at: P, radius: number, key = 'main', cone?: { at: P; way: number }): void => {
      if (boomed.has(key)) return
      boomed.add(key)
      if (power <= 1) return
      this.flashMap(c2, Math.min(0.4, 0.13 * power) * this.intensity, 380 * factor)
      rings.push({ at, r: Math.max(CELL, radius) * (1 + 0.35 * power), age: 0, life: 650 * factor, color: c2 })
      rings.push({ at, r: Math.max(CELL, radius) * 0.7 * (1 + 0.35 * power), age: -90, life: 650 * factor, color: c1 })
      if (fx.scorch) {
        if (cone) this.mark(cone.at, fx.length * CELL, material ?? 'fire', c1, c2, fx.clip, cone.way)
        else this.mark(at, Math.max(CELL * 0.6, radius * 0.95), material ?? 'fire', c1, c2, fx.clip)
      }
    }
    const drawRings = (dt: number): void => {
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]
        r.age += dt
        if (r.age < 0) continue
        const k = r.age / r.life
        if (k >= 1) {
          rings.splice(i, 1)
          continue
        }
        const e = 1 - (1 - k) ** 3
        paint.bit('air', 'ring', r.at, r.r * e * 2.15, r.r * e * 2.15, 0, r.color, 0.4 * (1 - k) ** 1.5)
      }
    }
    // Wind-up: light gathers on the caster before a big spell goes off.
    const gather = (at: P, k: number): void => {
      const r = CELL * (0.5 + 0.6 * power) * (1 - k * 0.6)
      const ball = CELL * 0.2 * (0.4 + k) * Math.sqrt(power)
      paint.glow('floor', at, r * 2, c1, 0.4 * k)
      paint.glow('air', at, ball * 3.4, c1, 0.5 * k)
      living?.body('air', 'blast', at, ball * 1.5, ball * 1.5, 0, { k: 0.17, alpha: Math.min(1, k * 3) })
      paint.glow('air', at, ball, mix(c2, 0xffffff, 0.4), 0.9 * k)
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2
        const d = r * (1 + Math.random())
        if (fx.particles !== 'none' && parts.length < fx.particleCount * 2)
          parts.push({ x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.2, vy: -Math.sin(a) * d * 2.2, age: 0, life: 380, size: 2.2 * size, color: Math.random() < 0.5 ? c1 : c2, v: Math.random() })
      }
    }

    const impact = (at: P, k: number): void => {
      // A splash of the material where a shot lands.
      const r = CELL * 0.8 * size
      if (!living) {
        glowG.circle(at.x, at.y, CELL * 0.45 * size * (0.4 + k)).stroke({ color: c2, width: 4 * size * (1 - k) + 1, alpha: 1 - k })
        return
      }
      paint.glow('floor', at, r * 2.4, c1, 0.5 * (1 - k) * fx.glow)
      living.body('air', 'blast', at, r, r, 0, { k })
      paint.glow('air', at, r * 1.1, mix(c2, 0xffffff, 0.4), 0.6 * (1 - k) ** 3 * Math.min(1, fx.glow))
      if (material === 'lightning') crawl(glowG, at, CELL * 0.36 * size, c1, 1 - k, living.t * 1000, seed)
    }

    // A miss: the shot sputters out where it ends up, with a puff and no flash.
    const fizzle = (at: P, k: number): void => {
      const r = CELL * 0.45 * size * (0.6 + k)
      for (let i = 0; i < 3; i++) paint.bit('air', 'puff', { x: at.x + Math.cos(i * 2.1 + seed) * r * 0.3 * (1 + k), y: at.y + Math.sin(i * 2.1 + seed) * r * 0.3 - k * CELL * 0.3 }, r * 2, r * 2, i + k, mix(c1, 0x666666, 0.6), 0.5 * (1 - k), false)
      paint.glow('air', at, r * 0.7, c1, 0.5 * (1 - k) ** 2)
    }

    // storm: where and when each strike lands; chain: the points it jumps between.
    const centres = (fx.points?.length ? fx.points : [fx.to]).map(px)
    const many = !!fx.points?.length
    const stormStrikes: { at: P; t: number; r: number; done?: boolean }[] = []
    if (fx.recipe === 'storm') {
      const n = many ? centres.length : fx.strikes
      for (let i = 0; i < n; i++) {
        const c = centres[i % centres.length]
        const rr = many ? 0 : Math.sqrt(Math.random()) * fx.radius * CELL * 0.85
        const a = Math.random() * Math.PI * 2
        stormStrikes.push({ at: { x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr }, t: (i / Math.max(1, n)) * 0.7 + Math.random() * 0.08, r: many ? fx.radius * CELL : Math.max(CELL * 0.6, fx.radius * CELL * 0.28) })
      }
    }
    const chainPts = fx.recipe === 'chain' ? [from, to, ...(fx.points ?? []).map(px)] : []
    // hit: a weapon blow drawn by its damage type (it keeps its own blood, chips and cracks).
    // kinetic and martial forms draw themselves the same way.
    const hitDraw = fx.recipe === 'hit' ? weaponHit(fx, from, to) : fx.recipe === 'kinetic' ? kineticFx(fx, from, to) : fx.recipe === 'martial' ? martialFx(fx, from, to, (fx.points ?? []).map(px)) : fx.recipe === 'bardic' ? bardicFx(fx, from, to, (fx.points ?? []).map(px)) : fx.recipe === 'feature' ? featureFx(fx, from, to, (fx.points ?? []).map(px)) : fx.recipe === 'arcane' ? arcaneFx(fx, from, to, (fx.points ?? []).map(px)) : undefined

    const picture = fx.drawn ? new DrawnFx(fx, from, to, { air: solids, floor: under, paint }, c1, c2) : null

    // Power gathers in the caster's hand, on the side it will go.
    const apart = Math.hypot(to.x - from.x, to.y - from.y)
    const hand = apart > CELL * 0.4 && fx.recipe !== 'nova' ? { x: from.x + ((to.x - from.x) / apart) * CELL * 0.42, y: from.y + ((to.y - from.y) / apart) * CELL * 0.42 } : from
    if (power >= 1.6 && this.intensity === 1) this.dimMap(Math.min(0.42, 0.2 * power), total)

    let elapsed = 0
    let shone = false
    let last = this.clock.now()
    let finished = false
    return new Promise<void>((resolve) => {
      const finish = (): void => {
        if (finished) return
        finished = true
        this.running.delete(finish)
        this.clock.cancel(raf)
        paint.destroy()
        low.destroy({ children: true })
        high.destroy({ children: true })
        for (const c of cut) if (!c.mask.destroyed) c.mask.destroy()
        resolve()
      }
      this.running.add(finish)
      let raf = 0
      const frame = (): void => {
        if (finished) return
        const now = this.clock.now()
        const dt = this.held ? 0 : Math.min(50, now - last)
        last = now
        if (!dt) {
          raf = this.clock.next(frame)
          return
        }
        elapsed += dt
        for (const g of drawn) g.clear()
        paint.begin()
        if (living) living.t = elapsed / 1000 / Math.max(0.4, factor)
        const k = elapsed / total
        shade(k)
        if (elapsed < windMs) {
          gather(hand, elapsed / windMs)
          drawParticles(dt)
          paint.end()
          raf = this.clock.next(frame)
          return
        }
        const el = elapsed - windMs
        if (!shone && el >= travelMs + (fx.recipe === 'projectile' ? mainMs * 0.75 : fx.drawn ? impactMs(fx) * factor - windMs : 0)) {
          shone = true
          this.shine?.(fx, mainMs)
        }
        if (cut.length && el >= travelMs + (fx.drawn ? impactMs(fx) * factor - windMs : 0)) clipNow()
        switch (fx.recipe) {
          case 'projectile':
            this.projectile(fx, { from, to, elapsed: el, mainMs, factor, trails, orb, emit, impact: fx.miss ? fizzle : impact, ease, glowG, c1, c2, shake: () => {
              if (fx.miss) return
              if (!shook && fx.shake) {
                shook = true
                this.shake(fx.shake, 300 * factor)
              }
              boom(to, CELL * fx.size)
            } })
            break
          case 'beam': {
            // A charged beam (Scorching Ray) gathers at the caster first, then fires like a laser.
            const chargeK = fx.charge ? 0.42 : 0
            if (el < mainMs * chargeK) {
              this.charge(fx, { at: from, toward: to, k: el / (mainMs * chargeK), el, emit, glowG, paint, c1, c2 })
              break
            }
            const fireMs = mainMs * (1 - chargeK)
            const fe = el - mainMs * chargeK
            const hitAt = fx.charge ? 0.06 : 0.15
            this.beam(fx, { from, to, k: fe / fireMs, el: fe, emit, glowG, living, seed, c1, c2, ease })
            if (fe > fireMs * hitAt && !fx.miss) boom(this.beamEnd(fx, from, to), CELL * fx.width)
            if (!shook && fx.shake && !fx.miss && fe > fireMs * hitAt) {
              shook = true
              this.shake(fx.shake, fireMs * 0.6)
            }
            if (fx.impact && !fx.miss && fe / fireMs > hitAt && fe / fireMs < 1.2) impact(this.beamEnd(fx, from, to), ((fe / fireMs - hitAt) / (1.2 - hitAt)) % 1)
            if (fx.miss && fe / fireMs > hitAt) fizzle(this.beamEnd(fx, from, to), Math.min(1, (fe / fireMs - hitAt) / 0.9))
            break
          }
          case 'cone':
            this.cone(fx, { from, to, k: el / mainMs, el, emit, glowG, living, seed, c1, c2, ease })
            if (el > mainMs * 0.25) {
              const ang = Math.atan2(to.y - from.y, to.x - from.x)
              boom({ x: from.x + Math.cos(ang) * fx.length * CELL * 0.6, y: from.y + Math.sin(ang) * fx.length * CELL * 0.6 }, fx.length * CELL * 0.4, 'main', { at: { x: from.x + Math.cos(ang) * CELL * 0.5, y: from.y + Math.sin(ang) * CELL * 0.5 }, way: ang })
              if (!shook && fx.shake) {
                shook = true
                this.shake(fx.shake, mainMs * 0.5)
              }
            }
            break
          case 'pillar': {
            const kk = el / mainMs
            if (kk > 0.3) {
              boom(to, fx.radius * CELL)
              if (!shook && fx.shake) {
                shook = true
                this.shake(fx.shake, 500 * factor * power)
              }
            }
            this.pillar(fx, { at: to, k: kk, emit, glowG, skyG, living, paint, c1, c2 })
            break
          }
          case 'nova': {
            const kk = el / mainMs
            boom(from, fx.radius * CELL)
            if (!shook && fx.shake) {
              shook = true
              this.shake(fx.shake, 500 * factor * power)
            }
            this.nova(fx, { at: from, k: kk, el, emit, glowG, living, paint, seed, c1, c2, ease })
            break
          }
          case 'storm':
            this.storm(fx, { el, mainMs, factor, emit, glowG, skyG, living, paint, seed, c1, c2, strikes: stormStrikes, boom, shake: (a, ms) => this.shake(a, ms) })
            break
          case 'chain':
            this.chain(fx, { el, mainMs, factor, emit, glowG, living, seed, c1, c2, impact, boom, hops: chainPts })
            if (!shook && fx.shake) {
              shook = true
              this.shake(fx.shake, mainMs * 0.6)
            }
            break
          case 'drawn':
            picture?.frame(el / mainMs, el / Math.max(0.1, factor), () => {
              if (fx.miss) return
              emit(to, Math.ceil(fx.particleCount * 0.7), 170 * Math.sqrt(size))
              boom(to, fx.wide ? fx.radius * CELL : CELL * fx.size)
              this.shake(fx.shake, 320 * factor * power)
            })
            break
          case 'glyph':
            if (fx.rift) this.rift(fx, { at: to, k: el / mainMs, el, emit, glowG, floorG, floorGlow, c1, c2, shake: (a, ms) => this.shake(a, ms * factor) })
            else this.glyph(fx, { at: to, k: el / mainMs, el, emit, paint, seed, c1, c2 })
            break
          case 'ward':
            this.ward(fx, { at: to, k: el / mainMs, el, emit, glowG, living, paint, c1, c2 })
            break
          case 'bind':
            this.bind(fx, { at: to, from, k: el / mainMs, el, emit, glowG, floorGlow, c1, c2 })
            break
          case 'hit':
          case 'kinetic':
          case 'martial':
          case 'bardic':
          case 'feature':
          case 'arcane':
            hitDraw?.({ glow: glowG, ground: smokeG, floor: floorG, floorGlow, paint, el, mainMs, dt, factor, shake: (a, ms) => this.shake(a, ms), flash: (c, st, ms) => this.flashMap(c, st * this.intensity, ms) })
            break
          case 'strike': {
            const hops = (fx.points ?? []).map(px)
            this.strike(fx, { from, to, el, mainMs, factor, emit, glowG, smokeG, living, paint, c1, c2, impact, fizzle, boom, shake: (a, ms) => this.shake(a, ms), hops })
            break
          }
          case 'burst': {
            if (el < travelMs) {
              const t = ease(el / travelMs)
              const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * CELL * 0.6 }
              const s2 = Math.min(1, el / travelMs + 0.04)
              const t2 = ease(s2)
              orb(at, 5 * size * Math.sqrt(power), Math.atan2((to.y - from.y) * (t2 - t) - (Math.sin(Math.PI * t2) - Math.sin(Math.PI * t)) * CELL * 0.6, (to.x - from.x) * (t2 - t)))
              emit(at, 1, 40)
            } else {
              if (!shook && fx.shake) {
                shook = true
                this.shake(fx.shake, 450 * factor * power)
              }
              boom(to, fx.radius * CELL)
              this.burst(fx, { at: to, k: (el - travelMs) / mainMs, el: el - travelMs, emit, glowG, living, paint, seed, c1, c2, ease })
            }
            break
          }
        }
        drawRings(dt)
        drawParticles(dt)
        paint.end()
        if (elapsed >= total) {
          finish()
          return
        }
        raf = this.clock.next(frame)
      }
      raf = this.clock.next(frame)
    })
  }

  private projectile(
    fx: ResolvedEffect,
    o: {
      from: P
      to: P
      elapsed: number
      mainMs: number
      factor: number
      trails: P[][]
      orb: (at: P, r: number, way?: number, n?: number) => void
      emit: Emit
      impact: (at: P, k: number) => void
      ease: (t: number) => number
      glowG: Graphics
      c1: number
      c2: number
      shake: () => void
    }
  ): void {
    const dx = o.to.x - o.from.x
    const dy = o.to.y - o.from.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    for (let i = 0; i < fx.count; i++) {
      const start = i * 140 * o.factor
      const t0 = (o.elapsed - start) / o.mainMs
      if (t0 < 0) continue
      const side = fx.count > 1 ? (i - (fx.count - 1) / 2) * 0.9 : 1
      if (t0 <= 1) {
        const t = o.ease(Math.min(1, t0))
        const lift = Math.sin(Math.PI * t) * fx.arc * CELL
        const at = {
          x: o.from.x + dx * t + (fx.count > 1 ? nx * lift * side : 0),
          y: o.from.y + dy * t + (fx.count > 1 ? ny * lift * side : -lift)
        }
        const tr = o.trails[i]
        tr.push(at)
        if (tr.length > 12) tr.shift()
        if (fx.trail && tr.length > 1 && fx.head !== 'orb') {
          for (let j = 1; j < tr.length; j++) {
            const a = j / tr.length
            o.glowG.moveTo(tr[j - 1].x, tr[j - 1].y).lineTo(tr[j].x, tr[j].y).stroke({ color: o.c1, width: (fx.head === 'arrow' ? 1.5 : 5) * fx.size * a, alpha: 0.6 * a })
          }
        }
        const prev = tr[tr.length - 2] ?? o.from
        const ang = Math.atan2(at.y - prev.y, at.x - prev.x)
        this.head(fx, at, ang, o, i)
        o.emit(at, fx.particleCount > 0 ? 1 : 0, 30)
      } else if (fx.impact && t0 < 1 + 350 / o.mainMs / Math.max(0.1, o.factor)) {
        if (i === fx.count - 1) o.shake()
        const k = (t0 - 1) / (350 / o.mainMs / Math.max(0.1, o.factor))
        if (k < 0.05) o.emit(o.to, Math.ceil(fx.particleCount / fx.count / 2), 120)
        o.impact(o.to, Math.min(1, k))
      }
    }
  }

  private head(fx: ResolvedEffect, at: P, ang: number, o: { orb: (at: P, r: number, way?: number, n?: number) => void; glowG: Graphics; c1: number; c2: number }, n: number): void {
    const s = fx.size
    const cos = Math.cos(ang)
    const sin = Math.sin(ang)
    const rot = (x: number, y: number): number[] => [at.x + x * cos - y * sin, at.y + x * sin + y * cos]
    switch (fx.head) {
      case 'arrow': {
        o.glowG.moveTo(...(rot(-26 * s, 0) as [number, number])).lineTo(...(rot(4 * s, 0) as [number, number])).stroke({ color: o.c1, width: 2.4 * s })
        o.glowG.poly([...rot(10 * s, 0), ...rot(1 * s, -4 * s), ...rot(1 * s, 4 * s)]).fill({ color: o.c2 })
        o.glowG.poly([...rot(-26 * s, 0), ...rot(-30 * s, -4 * s), ...rot(-21 * s, 0), ...rot(-30 * s, 4 * s)]).fill({ color: o.c1, alpha: 0.9 })
        break
      }
      case 'spear': {
        // A thrown javelin: a long wooden shaft with an iron head, and its shadow on the ground below.
        o.glowG.moveTo(...(rot(-34 * s, 7 * s) as [number, number])).lineTo(...(rot(6 * s, 7 * s) as [number, number])).stroke({ color: 0x000000, width: 2.4 * s, alpha: 0.18 })
        o.glowG.moveTo(...(rot(-34 * s, 0) as [number, number])).lineTo(...(rot(6 * s, 0) as [number, number])).stroke({ color: o.c1, width: 2.6 * s })
        o.glowG.poly([...rot(16 * s, 0), ...rot(5 * s, -3.2 * s), ...rot(3 * s, 0), ...rot(5 * s, 3.2 * s)]).fill({ color: o.c2 })
        o.glowG.moveTo(...(rot(-12 * s, -1.6 * s) as [number, number])).lineTo(...(rot(-8 * s, 1.6 * s) as [number, number])).stroke({ color: 0x6a4a2a, width: 1.2 * s })
        break
      }
      case 'shard':
        if (fx.glow) o.glowG.circle(at.x, at.y, 14 * s).fill({ color: o.c1, alpha: 0.18 * fx.glow })
        o.glowG.poly([...rot(14 * s, 0), ...rot(0, -5 * s), ...rot(-12 * s, 0), ...rot(0, 5 * s)]).fill({ color: o.c2 })
        break
      case 'none':
        break
      default:
        o.orb(at, 6 * s, ang, n)
    }
  }

  private beamEnd(fx: ResolvedEffect, from: P, to: P): P {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const d = Math.hypot(dx, dy) || 1
    const L = fx.length * CELL
    return { x: from.x + (dx / d) * L, y: from.y + (dy / d) * L }
  }

  private beam(fx: ResolvedEffect, o: { from: P; to: P; k: number; el: number; emit: Emit; glowG: Graphics; living: Living | null; seed: number; c1: number; c2: number; ease: (t: number) => number }): void {
    if (o.k > 1) return
    const end = this.beamEnd(fx, o.from, o.to)
    // A laser (charged) shoots out almost at once and thins away; a plain beam grows and fades.
    const grow = o.ease(Math.min(1, o.k / (fx.charge ? 0.06 : 0.18)))
    const fade = fx.charge ? (o.k < 0.45 ? 1 : Math.max(0, 1 - (o.k - 0.45) / 0.55)) : o.k > 0.7 ? 1 - (o.k - 0.7) / 0.3 : 1
    const tip = { x: o.from.x + (end.x - o.from.x) * grow, y: o.from.y + (end.y - o.from.y) * grow }
    const w = Math.max(5, fx.width * CELL * 0.55) * fx.size
    const dx = tip.x - o.from.x
    const dy = tip.y - o.from.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    const along = (t: number): P => ({ x: o.from.x + dx * t, y: o.from.y + dy * t })
    if (o.living) {
      const { paint } = o.living
      const way = Math.atan2(end.y - o.from.y, end.x - o.from.x)
      const full = Math.hypot(end.x - o.from.x, end.y - o.from.y)
      const lamps = Math.max(1, Math.round(len / (CELL * 1.6)))
      const lit = (power: number): void => {
        for (let i = 0; i < lamps; i++) paint.glow('floor', along((i + 0.5) / lamps), CELL * 1.5 + w * 1.5, o.c1, 0.4 * power * Math.min(1.4, fx.glow))
      }
      if (o.living.m === 'lightning') {
        // Below size 1 it is a thin streak (Rift Bolt): hardly any twigs, coloured to its core, a fainter light on the floor.
        const thin = fx.size < 1
        lit(bolt(o.glowG, o.from, tip, { el: o.el, seed: o.seed, color: o.c1, width: thin ? 6 * fx.size : Math.max(6, w * 0.42), power: fade, twigs: Math.round(len / (thin ? 260 : 60)), rough: 0.05 + 0.1 * fx.wobble, ...(thin ? { core: o.c2 } : {}) }) * (thin ? 0.7 : 1.3))
      } else {
        const mid = { x: (o.from.x + end.x) / 2, y: (o.from.y + end.y) / 2 }
        const wide = w * (fx.charge ? 1.15 : 0.95) + 5
        o.living.body('air', 'beam', mid, full / 2, wide, way, { k: o.k, seed: o.seed })
        lit(fade)
        if (o.living.m === 'fire' || o.living.m === 'holy' || o.living.m === 'force') {
          const core = (width: number, color: number, alpha: number): void => {
            o.glowG.moveTo(o.from.x, o.from.y).lineTo(tip.x, tip.y).stroke({ color, width, alpha, cap: 'round' })
          }
          core(wide * 0.42 * (0.3 + 0.7 * fade), o.c2, 0.3 * fade)
          core(Math.max(1.5, wide * 0.17 * fade), 0xffffff, 0.75 * fade)
        }
        if (o.k < 0.35) paint.glow('air', o.from, wide * (2.4 - o.k * 4), o.c2, 0.7 * (1 - o.k / 0.35))
      }
      o.emit(along(Math.random()), Math.ceil(fx.particleCount / 30), 60)
      return
    }
    const segs = Math.max(2, Math.round(len / 18))
    const pts: P[] = []
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const j = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * fx.wobble * w * 1.6
      pts.push({ x: o.from.x + dx * t + nx * j, y: o.from.y + dy * t + ny * j })
    }
    const stroke = (width: number, color: number, alpha: number): void => {
      o.glowG.moveTo(pts[0].x, pts[0].y)
      for (const p of pts.slice(1)) o.glowG.lineTo(p.x, p.y)
      o.glowG.stroke({ color, width, alpha, cap: 'round', join: 'round' })
    }
    if (fx.glow) stroke(w * 2.2, o.c1, 0.14 * fx.glow * fade)
    stroke(w, o.c1, 0.55 * fade)
    stroke(Math.max(2, w * 0.35), o.c2, 0.95 * fade)
    const at = pts[Math.floor(Math.random() * pts.length)]
    o.emit(at, Math.ceil(fx.particleCount / 30), 60)
  }

  private cone(fx: ResolvedEffect, o: { from: P; to: P; k: number; el: number; emit: Emit; glowG: Graphics; living: Living | null; seed: number; c1: number; c2: number; ease: (t: number) => number }): void {
    if (o.k > 1) return
    const ang = Math.atan2(o.to.y - o.from.y, o.to.x - o.from.x)
    const half = Math.atan(0.5)
    const start = { x: o.from.x + Math.cos(ang) * CELL * 0.5, y: o.from.y + Math.sin(ang) * CELL * 0.5 }
    const L = fx.length * CELL
    const fade = o.k > 0.6 ? 1 - (o.k - 0.6) / 0.4 : 1
    const reach = o.ease(Math.min(1, o.k / 0.45))
    const at = (d: number, a = ang): P => ({ x: start.x + Math.cos(a) * d, y: start.y + Math.sin(a) * d })
    if (o.living) {
      o.living.body('air', 'cone', at(L / 2), L / 2, L / 2, ang, { k: o.k, seed: o.seed })
      for (const t of [0.25, 0.55, 0.85]) if (reach > t - 0.15) o.living.paint.glow('floor', at(L * t), L * (0.2 + t * 0.4), o.c1, 0.34 * fade * Math.min(1.4, fx.glow))
      if (o.living.m === 'lightning')
        for (let i = 0; i < 4; i++) bolt(o.glowG, start, at(L * reach, ang + half * ((i + 0.5) / 2 - 1) * 0.92), { el: o.el + i * 47, seed: o.seed + i * 13, color: o.c1, width: 7, power: fade * 0.9, twigs: 3 })
    } else {
      const pts = [start.x, start.y]
      for (let i = 0; i <= 10; i++) {
        const p = at(L * reach, ang - half + (2 * half * i) / 10)
        pts.push(p.x, p.y)
      }
      o.glowG.poly(pts).fill({ color: o.c1, alpha: 0.4 * fade })
    }
    if (o.k < 0.6) o.emit(start, Math.ceil(fx.particleCount / 14), L / 0.7, { x: Math.cos(ang), y: Math.sin(ang), spread: half * 2 })
  }

  /** A column of fire or light slams down from above, then burns out. */
  private pillar(fx: ResolvedEffect, o: { at: P; k: number; emit: Emit; glowG: Graphics; skyG: Graphics; living: Living | null; paint: Paint; c1: number; c2: number }): void {
    if (o.k > 1) return
    const R = fx.radius * CELL
    const top = o.at.y - CELL * 14
    const drop = Math.min(1, o.k / 0.3)
    const kk = Math.max(0, (o.k - 0.3) / 0.7)
    const fade = 1 - kk
    const bottom = top + (o.at.y - top) * drop * drop
    const w = Math.max(CELL * 0.5, R * 0.9) * (o.k < 0.3 ? 0.6 + 0.4 * drop : 1 + kk * 0.2)
    const h = (bottom + w * 0.35 - top) / 2
    if (o.living) {
      if (h > 4) o.living.body('sky', 'shaft', { x: o.at.x, y: top + h }, h, w * 0.85, Math.PI / 2, { k: kk })
    } else o.skyG.poly([o.at.x - w * 0.2, top, o.at.x + w * 0.2, top, o.at.x + w * 0.5, bottom, o.at.x - w * 0.5, bottom]).fill({ color: o.c1, alpha: 0.35 * fade })
    o.paint.glow('sky', { x: o.at.x, y: bottom }, w * 0.9, mix(o.c2, 0xffffff, 0.4), 0.8 * fade * fade)
    // Its light on the floor grows as it comes down.
    o.paint.glow('floor', o.at, R * (1.3 + 0.6 * drop), o.c1, 0.6 * drop * drop * fade * Math.min(1.4, fx.glow))
    if (o.k >= 0.3) {
      o.living?.body('air', 'blast', o.at, R * 1.18, R * 1.18, 0, { k: kk })
      if (kk < 0.08) o.emit(o.at, Math.ceil(fx.particleCount / 3), R * 1.8)
      else o.emit({ x: o.at.x + (Math.random() - 0.5) * R * 1.4, y: o.at.y + (Math.random() - 0.5) * R * 1.4 }, Math.ceil(fx.particleCount / 50), R * 0.5, { x: 0, y: -1, spread: 0.8 })
    } else o.emit({ x: o.at.x + (Math.random() - 0.5) * w, y: bottom }, 2, 60, { x: 0, y: -1, spread: 1 })
  }

  /** A blast that rolls outward from the caster. */
  private nova(fx: ResolvedEffect, o: { at: P; k: number; el: number; emit: Emit; glowG: Graphics; living: Living | null; paint: Paint; seed: number; c1: number; c2: number; ease: (t: number) => number }): void {
    if (o.k > 1) return
    const R = fx.radius * CELL + CELL * 0.5
    const grow = 1 - (1 - Math.min(1, o.k / 0.6)) ** 2.2
    const fade = o.k < 0.4 ? 1 : 1 - (o.k - 0.4) / 0.6
    if (o.k < 0.05) {
      for (let i = 0; i < 4; i++) o.emit(o.at, Math.ceil(fx.particleCount / 12), R * 2)
    }
    const r = R * grow
    if (o.living) o.living.body('air', 'wave', o.at, R / 0.9, R / 0.9, 0, { k: o.k, seed: o.seed })
    else o.glowG.circle(o.at.x, o.at.y, r).stroke({ color: o.c1, width: Math.max(3, 14 * fade * fx.size), alpha: 0.6 * fade })
    o.paint.glow('floor', o.at, R * (0.5 + 0.9 * grow), o.c1, 0.5 * fade * Math.min(1.4, fx.glow))
    if (o.living?.m === 'lightning')
      for (let i = 0; i < 6; i++) {
        const a = o.seed + (i / 6) * Math.PI * 2
        bolt(o.glowG, o.at, { x: o.at.x + Math.cos(a) * r, y: o.at.y + Math.sin(a) * r }, { el: o.el + i * 41, seed: o.seed + i * 7, color: o.c1, width: 6, power: fade * 0.8, twigs: 2 })
      }
    if (o.k < 0.6) {
      const a = Math.random() * Math.PI * 2
      o.emit({ x: o.at.x + Math.cos(a) * r, y: o.at.y + Math.sin(a) * r }, Math.ceil(fx.particleCount / 30), CELL * 2, { x: Math.cos(a), y: Math.sin(a), spread: 0.6 })
    }
  }

  /** Strikes rain down over an area: hailstones, meteors, lightning. */
  private storm(
    fx: ResolvedEffect,
    o: {
      el: number
      mainMs: number
      factor: number
      emit: Emit
      glowG: Graphics
      skyG: Graphics
      living: Living | null
      paint: Paint
      seed: number
      c1: number
      c2: number
      strikes: { at: P; t: number; r: number; done?: boolean }[]
      boom: (at: P, r: number, key?: string) => void
      shake: (a: number, ms: number) => void
    }
  ): void {
    const fall = 260 * o.factor * (fx.points?.length ? 2 : 1)
    const burn = 700 * o.factor
    o.strikes.forEach((s, i) => {
      const t0 = s.t * o.mainMs
      const dt = o.el - t0
      if (dt < 0) return
      const electric = o.living?.m === 'lightning'
      const sky = { x: s.at.x - CELL * 1.2, y: s.at.y - CELL * 11 }
      if (dt < fall) {
        const f = dt / fall
        if (electric) {
          // The air glows where it is about to strike.
          o.paint.glow('floor', s.at, s.r * 1.4, o.c1, 0.35 * f)
          return
        }
        // Falling: from high up and to one side.
        const way = Math.atan2(9, 4)
        const sx = s.at.x - CELL * 4 * (1 - f)
        const sy = s.at.y - CELL * 9 * (1 - f)
        const head = Math.max(5, s.r * 0.17) * fx.size
        const h = head * 2.4
        const w = h * 3
        o.paint.glow('floor', s.at, s.r * 1.2, o.c1, 0.4 * f * f)
        o.paint.glow('sky', { x: sx, y: sy }, head * 4, o.c1, 0.5)
        if (o.living) o.living.body('sky', 'comet', { x: sx - Math.cos(way) * w * 0.62, y: sy - Math.sin(way) * w * 0.62 }, w, h, way, { k: 0, seed: o.seed + i * 5 })
        else o.skyG.circle(sx, sy, head).fill({ color: o.c2, alpha: 0.95 })
        o.paint.glow('sky', { x: sx, y: sy }, head * 1.2, mix(o.c2, 0xffffff, 0.5), 0.8)
        o.emit({ x: sx, y: sy }, 1, 30)
        return
      }
      const b = (dt - fall) / burn
      if (b > 1) return
      if (!s.done) {
        s.done = true
        o.emit(s.at, Math.ceil(fx.particleCount / Math.max(3, o.strikes.length)), s.r * 2.4)
        o.boom(s.at, s.r, `strike${i}`)
        if (fx.shake) o.shake(fx.shake * (fx.points?.length ? 1 : 0.5), 300 * o.factor)
      }
      const fade = b < 0.2 ? 1 : 1 - (b - 0.2) / 0.8
      if (electric && b < 0.5) bolt(o.skyG, sky, s.at, { el: dt - fall, seed: o.seed + i * 11, color: o.c1, width: 9 * fx.size, power: 1 - b * 1.6, twigs: 7, rough: 0.09, beat: 110 })
      if (o.living) o.living.body('air', 'blast', s.at, s.r * 1.2, s.r * 1.2, 0, { k: b, seed: o.seed + i * 5 })
      else o.glowG.circle(s.at.x, s.at.y, s.r).stroke({ color: o.c2, width: 4 * fade + 1, alpha: 0.8 * fade })
      o.paint.glow('floor', s.at, s.r * 2, o.c1, 0.55 * fade * Math.min(1.4, fx.glow))
      o.paint.glow('air', s.at, s.r * 0.8, mix(o.c2, 0xffffff, 0.4), 0.8 * (1 - b) ** 4)
    })
  }

  /** A bolt that leaps from the caster to each target in turn. */
  private chain(
    fx: ResolvedEffect,
    o: {
      el: number
      mainMs: number
      factor: number
      emit: Emit
      glowG: Graphics
      living: Living | null
      seed: number
      c1: number
      c2: number
      impact: (at: P, k: number) => void
      boom: (at: P, r: number, key?: string) => void
      hops: P[]
    }
  ): void {
    const hopMs = 260 * o.factor
    const hold = o.mainMs
    for (let i = 0; i < o.hops.length - 1; i++) {
      const t0 = i * hopMs
      const dt = o.el - t0
      if (dt < 0) continue
      const life = hold - t0 + hopMs * (o.hops.length - 1 - i)
      if (dt > life) continue
      const a = o.hops[i]
      const b = o.hops[i + 1]
      const grow = Math.min(1, dt / (hopMs * 0.6))
      const fade = dt < life * 0.6 ? 1 : 1 - (dt - life * 0.6) / (life * 0.4)
      const tip = { x: a.x + (b.x - a.x) * grow, y: a.y + (b.y - a.y) * grow }
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      let lit = fade
      if (!o.living || o.living.m === 'lightning') lit = bolt(o.glowG, a, tip, { el: dt, seed: o.seed + i * 17, color: o.c1, width: 9 * fx.size, power: fade, twigs: 4, rough: 0.05 + 0.1 * fx.wobble })
      else o.living.body('air', 'beam', mid, len / 2, 15 * fx.size + 4, Math.atan2(b.y - a.y, b.x - a.x), { k: grow < 1 ? grow * 0.14 : 0.14 + 0.86 * Math.min(1, dt / life), seed: o.seed + i * 9 })
      o.living?.paint.glow('floor', mid, Math.max(CELL * 1.5, len * 0.6), o.c1, 0.35 * lit * grow * Math.min(1.4, fx.glow))
      if (o.living?.m === 'lightning' && grow >= 1) crawl(o.glowG, b, CELL * 0.38, o.c1, fade, dt, o.seed + i)
      if (grow >= 1) {
        o.boom(b, CELL, `hop${i}`)
        if (dt < hopMs) o.emit(b, Math.ceil(fx.particleCount / o.hops.length / 6), 140)
        o.impact(b, Math.min(1, (dt - hopMs * 0.6) / (hopMs * 1.5)))
      }
    }
  }

  private burst(fx: ResolvedEffect, o: { at: P; k: number; el: number; emit: Emit; glowG: Graphics; living: Living | null; paint: Paint; seed: number; c1: number; c2: number; ease: (t: number) => number }): void {
    if (o.k > 1) return
    const R = fx.radius * CELL
    const fade = o.k > 0.35 ? 1 - (o.k - 0.35) / 0.65 : 1
    if (o.k < 0.06) o.emit(o.at, Math.ceil(fx.particleCount / 3), R * 1.6)
    else o.emit({ x: o.at.x + (Math.random() - 0.5) * R, y: o.at.y + (Math.random() - 0.5) * R }, Math.ceil(fx.particleCount / 40), R * 0.4)
    const flick = o.living?.m === 'fire' ? 0.88 + 0.12 * Math.sin(o.el / 23) : 1
    o.paint.glow('floor', o.at, R * 2, o.c1, 0.6 * fade ** 1.5 * flick * Math.min(1.4, fx.glow))
    if (!o.living) {
      const grow = o.ease(Math.min(1, o.k / 0.4))
      o.glowG.circle(o.at.x, o.at.y, R * grow).fill({ color: o.c1, alpha: 0.3 * fade }).stroke({ color: o.c2, width: Math.max(2, 6 * fx.size * fade), alpha: 0.85 * fade })
      return
    }
    if (fx.ring) o.living.body('air', 'wave', o.at, R / 0.9, R / 0.9, 0, { k: o.k, seed: o.seed })
    else o.living.body('air', 'blast', o.at, R * 1.18, R * 1.18, 0, { k: o.k, seed: o.seed })
    // The instant it goes off.
    if (fx.glow) o.paint.glow('air', o.at, R * (0.5 + 0.8 * Math.min(1, o.k / 0.25)), mix(o.c2, 0xffffff, 0.3), Math.min(0.9, 0.6 * fx.glow) * Math.max(0, 1 - o.k / 0.25) ** 2 * this.intensity)
    if (o.living.m === 'lightning')
      for (let i = 0; i < 5; i++) {
        const a = o.seed + (i / 5) * Math.PI * 2
        bolt(o.glowG, o.at, { x: o.at.x + Math.cos(a) * R * 0.92, y: o.at.y + Math.sin(a) * R * 0.92 }, { el: o.el + i * 37, seed: o.seed + i * 7, color: o.c1, width: 6, power: fade * 0.9, twigs: 2 })
      }
    // Smoke rolls up off a big fire.
    if ((fx.power ?? 1) > 1 && o.living.m === 'fire' && o.k > 0.3)
      for (let i = 0; i < 7; i++) {
        const sk = (o.k - 0.3) / 0.7
        const a = o.seed + i * 2.4
        const d = R * 0.55 * Math.sqrt((i + 0.5) / 7)
        const z = R * (0.5 + 0.35 * sk + (i % 3) * 0.1)
        o.paint.bit('air', 'puff', { x: o.at.x + Math.cos(a) * d, y: o.at.y + Math.sin(a) * d - sk * R * 0.35 }, z, z, a + sk * 0.4, 0x241d1a, 0.34 * Math.sin(Math.PI * Math.min(1, sk * 1.02)), false)
      }
  }

  /** glyph: a circle of runes is drawn on the ground, turns, flares and fades. */
  private glyph(fx: ResolvedEffect, o: { at: P; k: number; el: number; emit: Emit; paint: Paint; seed: number; c1: number; c2: number }): void {
    const { at, k } = o
    if (k > 1) return
    const R = Math.max(CELL * 0.6, fx.radius * CELL)
    const fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25
    const flare = Math.sin(Math.min(1, k / 0.5) * Math.PI)
    o.paint.ground('sigil', at, R * 1.08, { k, t: o.el / 1000, x: Math.min(1.1, k / 0.32), alpha: fade * (0.75 + 0.35 * flare), c1: o.c1, c2: o.c2, seed: o.seed })
    o.paint.glow('floor', at, R * 1.5, o.c1, (0.2 + 0.25 * flare) * fx.glow * fade)
    if (k > 0.3 && k < 0.8) o.emit({ x: at.x + (Math.random() - 0.5) * R * 1.4, y: at.y + (Math.random() - 0.5) * R * 1.4 }, 1, 25)
  }

  /**
   * glyph with rift (Banishment): a rift tears open under the creature, its arms swirl faster and faster
   * dragging light inward, then it collapses to a point with a flash. A save (miss): it shudders,
   * sputters and shuts with nothing taken.
   */
  private rift(
    fx: ResolvedEffect,
    o: { at: P; k: number; el: number; emit: Emit; glowG: Graphics; floorG: Graphics; floorGlow: Graphics; c1: number; c2: number; shake: (amount: number, ms: number) => void }
  ): void {
    // The rift is a hole in the floor: only its last flash is in the air.
    const { at, k, floorGlow: g, floorG, c1, c2 } = o
    if (k > 1) return
    const R = Math.max(CELL * 0.9, fx.radius * CELL)
    const failAt = 0.5
    const closeAt = 0.72
    // How open the rift is: grows, holds, then snaps shut (or gutters out on a save).
    let open = 1 - (1 - Math.min(1, k / 0.28)) ** 3
    if (fx.miss && k > failAt) open *= Math.max(0, 1 - (k - failAt) / 0.3) * (0.75 + 0.25 * Math.sin(o.el / 22))
    else if (!fx.miss && k > closeAt) open *= Math.max(0, 1 - ((k - closeAt) / 0.1) ** 2)
    const r = R * open
    const spin = (o.el / 1000) * (2 + 6 * Math.min(1, k / closeAt))
    if (r > 1) {
      // The dark heart of the rift, with a bright rim.
      floorG.circle(at.x, at.y, r * 0.95).fill({ color: 0x0a0614, alpha: 0.55 })
      g.circle(at.x, at.y, r * 1.08).fill({ color: c1, alpha: 0.12 * fx.glow })
      g.circle(at.x, at.y, r).stroke({ color: c1, width: 4, alpha: 0.7 })
      g.circle(at.x, at.y, r * 0.98).stroke({ color: c2, width: 1.5, alpha: 0.9 })
      // Spiral arms that twist in toward the middle.
      const arms = 6
      for (let j = 0; j < arms; j++) {
        const base = spin + (j / arms) * Math.PI * 2
        let px0 = at.x + Math.cos(base) * r
        let py0 = at.y + Math.sin(base) * r
        for (let s = 1; s <= 10; s++) {
          const f = 1 - s / 10
          const ang = base + (1 - f) * 2.4
          const x = at.x + Math.cos(ang) * r * f
          const y = at.y + Math.sin(ang) * r * f
          g.moveTo(px0, py0).lineTo(x, y).stroke({ color: s < 5 ? c1 : c2, width: 3.2 * f + 0.8, alpha: 0.75 * (0.4 + f * 0.6), cap: 'round' })
          px0 = x
          py0 = y
        }
      }
      g.circle(at.x, at.y, r * 0.16).fill({ color: c2, alpha: 0.8 })
      // Light pulled in from all round.
      if (Math.random() < 0.9) {
        const a = Math.random() * Math.PI * 2
        const p = { x: at.x + Math.cos(a) * r * 1.5, y: at.y + Math.sin(a) * r * 1.5 }
        o.emit(p, 1, 90 * open, { x: at.x - p.x, y: at.y - p.y, spread: 0.3 })
      }
    }
    if (!fx.miss && k > closeAt + 0.08 && k < closeAt + 0.3) {
      // It snaps shut: a flash and a ring.
      const fk = (k - closeAt - 0.08) / 0.22
      o.glowG.circle(at.x, at.y, R * 0.6 * (1 - fk) + 4).fill({ color: 0xffffff, alpha: 0.9 * (1 - fk) })
      o.glowG.circle(at.x, at.y, R * (0.4 + fk * 1.4)).stroke({ color: c2, width: 4 * (1 - fk) + 1, alpha: 0.85 * (1 - fk) })
      if (fk < 0.08) {
        o.emit(at, 14, 160)
        if (fx.shake) o.shake(fx.shake, 350)
      }
    }
    if (fx.miss && k > failAt && k < failAt + 0.3 && Math.random() < 0.5) o.emit({ x: at.x + (Math.random() - 0.5) * r * 2, y: at.y + (Math.random() - 0.5) * r * 2 }, 1, 70)
  }

  /** ward: a shell round a creature: a hex shield, a bubble, plates of force, or a watching eye. */
  private ward(fx: ResolvedEffect, o: { at: P; k: number; el: number; emit: Emit; glowG: Graphics; living: Living | null; paint: Paint; c1: number; c2: number }): void {
    const { at, k, glowG: g, c1, c2 } = o
    if (k > 1) return
    const R = CELL * 0.62 * fx.size
    const grow = 1 - (1 - Math.min(1, k / 0.25)) ** 3
    const fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
    const a = fade
    if (k < 0.05) o.emit(at, Math.ceil(fx.particleCount / 2), 90)
    switch (fx.shape) {
      case 'hex': {
        // A shield of hexagons that snaps up in front of the creature.
        const r = R * 0.9 * grow
        const hexAt = (cx: number, cy: number, rr: number): number[] => {
          const out: number[] = []
          for (let i = 0; i < 6; i++) out.push(cx + Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * rr, cy + Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * rr)
          return out
        }
        g.poly(hexAt(at.x, at.y, r * 1.25)).fill({ color: c1, alpha: 0.18 * a }).stroke({ color: c2, width: 3, alpha: a })
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3
          g.poly(hexAt(at.x + Math.cos(ang) * r * 0.62, at.y + Math.sin(ang) * r * 0.62, r * 0.34)).stroke({ color: c1, width: 1.4, alpha: a * 0.8 })
        }
        // A bright flash across it as it forms.
        if (k < 0.4) g.poly(hexAt(at.x, at.y, r * 1.25)).fill({ color: c2, alpha: 0.4 * (1 - k / 0.4) })
        break
      }
      case 'plates': {
        // Mage Armor: curved plates of force settle round the body.
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3
          const d = R * (1.6 - 0.6 * grow)
          const cx = at.x + Math.cos(ang) * d * 0.55
          const cy = at.y + Math.sin(ang) * d * 0.55
          arcOf(g, cx, cy, R * 0.45, ang - 0.9, ang + 0.9).stroke({ color: c1, width: 4, alpha: a * 0.85 })
          arcOf(g, cx, cy, R * 0.45, ang - 0.6, ang + 0.6).stroke({ color: c2, width: 1.5, alpha: a })
        }
        break
      }
      case 'eye': {
        // An eye of light opens, looks about and closes.
        const open = Math.sin(Math.min(1, k) * Math.PI)
        const w = R * 1.1
        const h = R * 0.55 * open
        g.moveTo(at.x - w, at.y).quadraticCurveTo(at.x, at.y - h * 2, at.x + w, at.y).quadraticCurveTo(at.x, at.y + h * 2, at.x - w, at.y).fill({ color: c1, alpha: 0.2 * a }).stroke({ color: c2, width: 2, alpha: a })
        const look = Math.sin(o.el / 260) * w * 0.3
        g.circle(at.x + look, at.y, R * 0.3 * open).fill({ color: c1, alpha: a })
        g.circle(at.x + look, at.y, R * 0.12 * open).fill({ color: 0x10121a, alpha: a })
        break
      }
      case 'flames': {
        // Fire Shield: tongues of flame whirl up round the body and settle into a flickering cloak.
        const n = 9
        const swirl = (1 - grow) * 2.5 + o.el / 900
        const r0 = R * (0.95 + 0.9 * (1 - grow))
        if (o.living) {
          o.living.body('air', 'mantle', at, r0 * 1.5, r0 * 1.5, 0, { k: 1, alpha: a * grow })
          for (let i = 0; i < n; i++) {
            const ang = swirl + (i / n) * Math.PI * 2
            const len = R * (0.35 + 0.35 * grow) * (0.85 + 0.15 * Math.sin(o.el / 60 + i * 2.3))
            const lean = ang + 0.45
            o.living.body('air', 'comet', { x: at.x + Math.cos(ang) * r0 + Math.cos(lean) * len * 0.6, y: at.y + Math.sin(ang) * r0 + Math.sin(lean) * len * 0.6 }, len, R * 0.3, lean + Math.PI, { k: 0, alpha: a, seed: i * 7 })
          }
        }
        if (k < 0.35 && k > 0.2) o.paint.bit('air', 'ring', at, R * (1 + (k - 0.2) * 6) * 2, R * (1 + (k - 0.2) * 6) * 2, 0, c2, 0.7 * (1 - (k - 0.2) / 0.15))
        if (Math.random() < 0.7 * a) o.emit({ x: at.x + (Math.random() - 0.5) * R * 2, y: at.y + (Math.random() - 0.5) * R * 2 }, 1, 50)
        break
      }
      case 'sigil': {
        // Death Ward: a holy sign drifts down onto the creature, sinks in and leaves a halo.
        const fall = 1 - (1 - Math.min(1, k / 0.45)) ** 2
        const sy = at.y - R * 2.2 * (1 - fall)
        const sc = 1.6 - 0.6 * fall
        const sink = k < 0.45 ? 1 : Math.max(0, 1 - (k - 0.45) / 0.35)
        const s = R * 0.5 * sc
        const al = a * sink
        // A loop above a cross: drawn bright with a soft glow behind.
        g.circle(at.x, sy, s * 1.3).fill({ color: c1, alpha: 0.18 * al })
        for (const [col, w] of [
          [c1, 6],
          [c2, 2.4]
        ] as const) {
          g.ellipse(at.x, sy - s * 0.55, s * 0.32, s * 0.42).stroke({ color: col, width: w, alpha: al })
          g.moveTo(at.x, sy - s * 0.12).lineTo(at.x, sy + s * 0.95).stroke({ color: col, width: w, alpha: al, cap: 'round' })
          g.moveTo(at.x - s * 0.5, sy + s * 0.12).lineTo(at.x + s * 0.5, sy + s * 0.12).stroke({ color: col, width: w, alpha: al, cap: 'round' })
        }
        if (k > 0.42) {
          const hk = Math.min(1, (k - 0.42) / 0.4)
          g.circle(at.x, at.y, R * (0.9 + hk * 0.9)).stroke({ color: c2, width: 3 * (1 - hk) + 1, alpha: 0.8 * (1 - hk) * a })
          g.circle(at.x, at.y, R * 0.95).stroke({ color: c1, width: 2, alpha: 0.6 * a })
          if (k < 0.47) o.emit(at, 4, 80)
        }
        break
      }
      default: {
        // A shimmering bubble with a moving highlight.
        const r = R * 1.15 * grow
        if (o.living) o.living.body('air', 'shell', at, r / 0.85, r / 0.85, 0, { k: 1, alpha: a })
        else g.circle(at.x, at.y, r).stroke({ color: c2, width: 2.5, alpha: a * 0.9 })
        const hl = o.el / 300
        arcOf(g, at.x, at.y, r * 0.82, hl, hl + 0.9).stroke({ color: 0xffffff, width: 2, alpha: a * 0.6, cap: 'round' })
      }
    }
    o.paint.glow('floor', at, R * 2.4, c1, 0.3 * fx.glow * a)
    o.paint.glow('air', at, R * 1.9, c1, 0.12 * fx.glow * a)
  }

  /** A charged beam's wind-up: light pulls into a bright point at the caster, flickering toward the target. */
  private charge(fx: ResolvedEffect, o: { at: P; toward: P; k: number; el: number; emit: Emit; glowG: Graphics; paint: Paint; c1: number; c2: number }): void {
    const { at, k, glowG: g, c1, c2 } = o
    const ang = Math.atan2(o.toward.y - at.y, o.toward.x - at.x)
    const tip = { x: at.x + Math.cos(ang) * CELL * 0.45, y: at.y + Math.sin(ang) * CELL * 0.45 }
    const grow = k * k
    const flick = 0.75 + 0.25 * Math.sin(o.el / 25)
    o.paint.glow('floor', tip, CELL * 1.6 * fx.size, c1, 0.5 * grow)
    o.paint.glow('air', tip, CELL * (0.95 - 0.35 * grow) * fx.size, c1, 0.3 + 0.35 * grow)
    o.paint.glow('air', tip, CELL * 0.2 * (1 + 1.6 * grow) * fx.size * flick, mix(c2, 0xffffff, 0.4), 0.7 + 0.3 * grow)
    // Streaks of light drawn in to the point.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + o.el / 180
      const r0 = CELL * (0.9 - 0.5 * ((o.el / 160 + i / 5) % 1))
      g.moveTo(tip.x + Math.cos(a) * r0, tip.y + Math.sin(a) * r0)
        .lineTo(tip.x + Math.cos(a) * r0 * 0.55, tip.y + Math.sin(a) * r0 * 0.55)
        .stroke({ color: c2, width: 1.6, alpha: 0.35 + 0.5 * grow })
    }
    if (Math.random() < 0.6) o.emit({ x: tip.x + (Math.random() - 0.5) * CELL * 1.2, y: tip.y + (Math.random() - 0.5) * CELL * 1.2 }, 1, 20)
  }

  /** bind: bands of light wrap round a creature and tighten (Hold Person, Command). */
  private bind(fx: ResolvedEffect, o: { at: P; from: P; k: number; el: number; emit: Emit; glowG: Graphics; floorGlow: Graphics; c1: number; c2: number }): void {
    const { at, k, glowG: g, c1, c2 } = o
    if (k > 1) return
    if (fx.chains) {
      this.chains(fx, o)
      return
    }
    const R = CELL * 0.6 * fx.size
    const tight = 1 - (1 - Math.min(1, k / 0.55)) ** 2
    const fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25
    for (let i = 0; i < 3; i++) {
      const y = at.y + (i - 1) * R * 0.5
      const rx = R * (1.9 - 0.85 * tight)
      const ry = R * 0.32 * (1.9 - 0.85 * tight)
      const turn = o.el / 380 + i * 2.1
      // The far half of each band passes behind the creature, the near half in front of it.
      for (const [half, a0] of [
        [o.floorGlow, Math.PI],
        [g, 0]
      ] as const) {
        half.moveTo(at.x + Math.cos(a0) * rx, y)
        for (let j = 1; j <= 16; j++) half.lineTo(at.x + Math.cos(a0 + (j / 16) * Math.PI) * rx, y + Math.sin(a0 + (j / 16) * Math.PI) * ry)
        half.stroke({ color: c1, width: 3, alpha: 0.75 * fade })
      }
      // A bright bead runs round each band.
      ;(Math.sin(turn) < 0 ? o.floorGlow : g).circle(at.x + Math.cos(turn) * rx, y + Math.sin(turn) * ry, 3).fill({ color: c2, alpha: fade })
    }
    if (k > 0.5 && k < 0.6) o.emit(at, 4, 60)
    if (fx.glow) g.circle(at.x, at.y, R * 1.4).fill({ color: c1, alpha: 0.1 * fx.glow * fade * tight })
  }

  /**
   * bind with chains: ghostly chains burst out of the caster and lash across to the target,
   * then whip round it one after another (the tail reeling in off the caster) and snap tight with a flash.
   * A save (miss): they wrap, then break and fade. A caster on the target's own square skips the lash.
   */
  private chains(fx: ResolvedEffect, o: { at: P; from: P; k: number; el: number; emit: Emit; glowG: Graphics; c1: number; c2: number }): void {
    const { at, from, k, glowG: g, c1, c2 } = o
    const R = CELL * 0.42 * fx.size
    const link = Math.max(7, CELL * 0.2 * fx.size)
    const bands = bindBands(at.x, at.y, R)
    const lashing = Math.hypot(at.x - from.x, at.y - from.y) > CELL * 0.5
    // Timeline: the lash out of the caster, then the wrap, the snap, and (on a save) the break.
    const lashK = lashing ? 0.3 : 0
    const breakAt = lashK + 0.4
    const snap = lashK + 0.35
    const bends = [0.16, -0.16, 0.04]
    if (lashing && k < lashK + 0.05) {
      // The chains well up out of the caster.
      const ck = Math.min(1, k / 0.08) * (k < lashK ? 1 : 1 - (k - lashK) / 0.05)
      g.circle(from.x, from.y, CELL * 0.45 * fx.size).fill({ color: c1, alpha: 0.22 * ck })
      g.circle(from.x, from.y, CELL * 0.18 * fx.size).fill({ color: c2, alpha: 0.5 * ck })
      if (k < 0.04) o.emit(from, 2, 50)
    }
    for (const [i, b0] of bands.entries()) {
      const bend = bends[i]
      // Where this loop starts round the target: where its chain arrives from the caster.
      const start = -Math.PI / 2 + i * 1.3
      const t0 = lashK * 0.85 + i * 0.07
      const kk = Math.max(0, Math.min(1, (k - t0) / 0.25))
      const wrap = 1 - (1 - kk) ** 2
      if (lashing) {
        // 1. The chain lashes out of the caster toward the target; 2. its tail reels in as it wraps.
        const l0 = i * 0.05
        const lk = Math.max(0, Math.min(1, (k - l0) / (lashK * 0.85 - l0)))
        const reach = 1 - (1 - lk) ** 3
        if (lk > 0 && wrap < 1) {
          const end = bandPoint({ ...b0, rx: b0.rx * 2.3, ry: b0.ry * 2.3 }, start)
          drawChainCurve(g, from, end, bend, wrap, reach, { link, color: c1, color2: c2, alpha: 0.95 })
          if (lk < 1) {
            const head = curvePoint(from, end, bend, reach)
            g.circle(head.x, head.y, link * 0.45).fill({ color: c2, alpha: 0.9 })
            g.circle(head.x, head.y, link * 0.9).fill({ color: c1, alpha: 0.3 })
            o.emit(head, 1, 40)
          }
        }
      }
      if (kk <= 0) continue
      // Each loop whips round in turn: wide and loose at first, cinching tight as it closes.
      const loose = 1 + 1.3 * (1 - wrap)
      let b = { ...b0, rx: b0.rx * loose, ry: b0.ry * loose }
      let alpha = 0.95
      if (fx.miss && k > breakAt) {
        // The save: the chains burst outward and fade.
        const bk = Math.min(1, (k - breakAt) / (1 - breakAt))
        b = { ...b0, rx: b0.rx * (1 + bk * 0.9), ry: b0.ry * (1 + bk * 0.9) }
        alpha = 0.95 * (1 - bk)
      } else if (!fx.miss && k > 0.85) alpha = 0.95 * (1 - (k - 0.85) / 0.15) * 0.7 + 0.25
      const a1 = start + Math.PI * 2 * wrap
      drawChain(g, b, start, a1, { link, color: c1, color2: c2, alpha })
      if (wrap < 1) {
        // The lashing end of the chain, glowing.
        const head = bandPoint(b, a1)
        g.circle(head.x, head.y, link * 0.45).fill({ color: c2, alpha: 0.9 })
        g.circle(head.x, head.y, link * 0.9).fill({ color: c1, alpha: 0.3 })
        o.emit(head, 1, 50)
      }
    }
    // They snap tight: a flash and a ring of sparks.
    const snapLen = 0.2
    if (k > snap && k < snap + snapLen && !(fx.miss && k > breakAt)) {
      const sk = (k - snap) / snapLen
      g.circle(at.x, at.y, R * (1.2 + sk * 0.8)).stroke({ color: c2, width: 3 * (1 - sk) + 1, alpha: 0.8 * (1 - sk) })
      if (sk < 0.15) o.emit(at, 6, 90)
    }
    if (fx.miss && k > breakAt && k < breakAt + 0.06) o.emit(at, 8, 120)
    const held = Math.min(1, Math.max(0, (k - lashK * 0.85) * 3))
    if (fx.glow) g.circle(at.x, at.y, R * 1.5).fill({ color: c1, alpha: 0.12 * fx.glow * held * (fx.miss && k > breakAt ? 1 - (k - breakAt) / (1 - breakAt) : 1) })
  }

  /**
   * strike: a blade swings into a creature with a broad crescent of magic fire; on a miss it glances wide.
   * Hops: the fire leaps on in a high, slow arc to the next creatures.
   */
  private strike(
    fx: ResolvedEffect,
    o: {
      from: P
      to: P
      el: number
      mainMs: number
      factor: number
      emit: Emit
      glowG: Graphics
      smokeG: Graphics
      living: Living | null
      paint: Paint
      c1: number
      c2: number
      impact: (at: P, k: number) => void
      fizzle: (at: P, k: number) => void
      boom: (at: P, radius: number, key?: string) => void
      shake: (amount: number, ms: number) => void
      hops: P[]
    }
  ): void {
    const { from, to, glowG: g, c1, c2 } = o
    const k = o.el / o.mainMs
    const ang = Math.atan2(to.y - from.y, to.x - from.x)
    const hot = mix(c2, 0xffffff, 0.5)
    if (k <= 1) {
      // 1. Fire gathers along the blade at the swinger.
      if (k < 0.2) {
        const kk = k / 0.2
        const at = { x: from.x + Math.cos(ang) * CELL * 0.45, y: from.y + Math.sin(ang) * CELL * 0.45 }
        g.circle(at.x, at.y, CELL * 0.35 * kk * fx.size).fill({ color: c1, alpha: 0.35 * kk })
        if (o.living) flame(o.living, at.x, at.y + 6, CELL * 0.6 * kk * fx.size, 8 * fx.size, 0)
        o.emit(at, 1, 40)
      }
      // 2. A crescent of fire sweeps through the target's square (past it on a miss), about one tile across:
      // a tight arc whose middle passes through the target, so it never swipes over the squares around it.
      const swingArc = CELL * 0.55
      const cx = to.x - Math.cos(ang) * swingArc
      const cy = to.y - Math.sin(ang) * swingArc
      const sweep = 1.9
      const start = ang - sweep / 2 + (fx.miss ? 0.5 : 0)
      if (k >= 0.12) {
        const t = Math.min(1, (k - 0.12) / 0.38)
        const head = start + sweep * (1 - (1 - t) ** 3)
        const fade = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45
        const tail = Math.max(start, head - 1.1 - 0.4 * (1 - fade))
        const steps = 22
        // The crescent: thick at the leading edge, thin at the tail.
        const outer: number[] = []
        const inner: number[] = []
        for (let i = 0; i <= steps; i++) {
          const a1 = tail + ((head - tail) * i) / steps
          const w = (0.1 + 0.9 * (i / steps) ** 1.4) * CELL * 0.3 * fx.size
          outer.push(cx + Math.cos(a1) * (swingArc + w * 0.5), cy + Math.sin(a1) * (swingArc + w * 0.5))
          inner.unshift(cy + Math.sin(a1) * (swingArc - w * 0.5))
          inner.unshift(cx + Math.cos(a1) * (swingArc - w * 0.5))
        }
        const pts = [...outer, ...inner]
        arcOf(g, cx, cy, swingArc, tail, head).stroke({ color: c1, width: CELL * 0.42 * fx.size, alpha: 0.14 * fade })
        g.poly(pts).fill({ color: c1, alpha: 0.6 * fade })
        arcOf(g, cx, cy, swingArc, tail + (head - tail) * 0.3, head).stroke({ color: hot, width: 3 * fx.size, alpha: 0.95 * fade, cap: 'round' })
        arcOf(g, cx, cy, swingArc * 1.1, tail + (head - tail) * 0.55, head).stroke({ color: c2, width: 2 * fx.size, alpha: 0.8 * fade, cap: 'round' })
        // Tongues of flame licking up off the crescent.
        for (let i = 2; i <= steps; i += 3) {
          const a1 = tail + ((head - tail) * i) / steps
          const r1 = swingArc + CELL * 0.08
          const fl = (0.25 + 0.75 * (i / steps)) * CELL * 0.32 * fx.size * fade
          if (o.living) flame(o.living, cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1, fl * 1.3, 5 * fx.size, i * 97)
        }
        if (t < 1) {
          const tip = { x: cx + Math.cos(head) * swingArc, y: cy + Math.sin(head) * swingArc }
          o.emit(tip, 2, 60)
          g.circle(tip.x, tip.y, 6 * fx.size).fill({ color: 0xffffff, alpha: 0.85 })
          g.circle(tip.x, tip.y, 13 * fx.size).fill({ color: c1, alpha: 0.35 })
        }
      }
      // 3. The blow lands: a flash, a burst of fire and flames that cling to the target.
      if (k >= 0.4) {
        const kk = Math.min(1, (k - 0.4) / 0.6)
        if (fx.miss) o.fizzle({ x: to.x + Math.cos(ang + 1.2) * CELL * 0.6, y: to.y + Math.sin(ang + 1.2) * CELL * 0.6 }, kk)
        else {
          if (kk < 0.05) {
            o.emit(to, Math.ceil(fx.particleCount * 0.7), 170)
            o.boom(to, CELL * 1.1)
            o.shake(fx.shake || 0.3, 300 * o.factor)
          }
          o.impact(to, Math.min(1, kk * 1.6))
          const cling = kk < 0.7 ? 1 : 1 - (kk - 0.7) / 0.3
          o.paint.glow('air', to, CELL * (1 + kk * 0.5), c1, 0.4 * (1 - kk) * Math.max(0.6, fx.glow))
          o.paint.glow('floor', to, CELL * 1.7, c1, 0.5 * (1 - kk))
          for (let i = 0; i < 7; i++) {
            const a1 = (i / 7) * Math.PI * 2 + 0.3
            const fxp = to.x + Math.cos(a1) * CELL * 0.36
            const fyp = to.y + Math.sin(a1) * CELL * 0.3 + CELL * 0.18
            if (o.living) flame(o.living, fxp, fyp, CELL * (0.45 + 0.2 * Math.sin(o.el / 90 + i)) * cling * fx.size, 8 * fx.size, i * 131)
          }
          if (kk > 0.1 && kk < 0.8) o.emit({ x: to.x + (Math.random() - 0.5) * CELL * 0.6, y: to.y }, 1, 60)
        }
      }
      return
    }
    // 4. The fire leaps on: a ball of green flame in a high, slow arc to each next creature.
    const per = STRIKE_HOP_MS * o.factor
    const after = o.el - o.mainMs
    let prev = to
    for (const [i, hop] of o.hops.entries()) {
      const t0 = (after - i * per) / per
      if (t0 < 0) break
      const flight = 0.78
      if (t0 <= 1) {
        const dist = Math.hypot(hop.x - prev.x, hop.y - prev.y)
        const height = Math.max(CELL * 3, dist * 1.2)
        const pos = (tt: number): P => {
          const e = tt < 0.5 ? 2 * tt * tt : 1 - (-2 * tt + 2) ** 2 / 2
          return { x: prev.x + (hop.x - prev.x) * e, y: prev.y + (hop.y - prev.y) * e - Math.sin(Math.PI * e) * height }
        }
        if (t0 < flight) {
          const tt = t0 / flight
          const at = pos(tt)
          // A shadow on the ground beneath it.
          const ground = { x: prev.x + (hop.x - prev.x) * tt, y: prev.y + (hop.y - prev.y) * tt }
          o.smokeG.ellipse(ground.x, ground.y + CELL * 0.2, CELL * 0.22, CELL * 0.08).fill({ color: 0x000000, alpha: 0.25 })
          // A trail of fire behind it.
          for (let j = 10; j >= 1; j--) {
            const p0 = pos(Math.max(0, tt - j * 0.018))
            g.circle(p0.x, p0.y, (12 - j) * 1.1 * fx.size).fill({ color: j < 4 ? c2 : c1, alpha: 0.5 * (1 - j / 11) })
          }
          o.paint.glow('air', at, 44 * fx.size, c1, 0.6)
          o.paint.glow('air', at, 20 * fx.size, mix(c2, 0xffffff, 0.4), 0.95)
          if (o.living) flame(o.living, at.x, at.y + 6, 34 * fx.size, 12 * fx.size, 0)
          o.emit(at, 2, 45)
          if (tt < 0.06) o.emit(prev, 6, 90)
        } else {
          // It lands: a burst of green fire on the second creature.
          const kk = (t0 - flight) / (1 - flight)
          if (kk < 0.08) {
            o.emit(hop, Math.ceil(fx.particleCount * 0.6), 160)
            o.boom(hop, CELL * 0.9, `hop${i}`)
            o.shake((fx.shake || 0.3) * 0.8, 260 * o.factor)
          }
          o.impact(hop, Math.min(1, kk * 1.3))
          o.paint.glow('floor', hop, CELL * 1.5, c1, 0.5 * (1 - kk))
          for (let j = 0; j < 6; j++) {
            const a1 = (j / 6) * Math.PI * 2
            if (o.living) flame(o.living, hop.x + Math.cos(a1) * CELL * 0.3, hop.y + Math.sin(a1) * CELL * 0.25 + CELL * 0.15, CELL * 0.5 * (1 - kk) * fx.size, 7 * fx.size, j * 77)
          }
        }
      }
      prev = hop
    }
  }

}

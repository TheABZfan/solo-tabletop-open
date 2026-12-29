import { CREATURE_HEIGHT, cuts, groundAt } from '../shared/cover'
import { floorHeight, levelsOf, nextFloor, onFloor, seenThrough } from '../shared/floors'
import type { FogSettings, Scene, Token } from '../shared/scene'
import { SAMPLES, computeSight, pointVisible, seenOver, sightBlockers, type Pt, type Seg, type Sight } from '../shared/sight'
import { partySight, sceneLights, tokenCentre, type SightNow } from './fog'

/**
 * The party's sight in a scene with several floors. Each floor is worked out on its own as before; then whoever
 * stands on another floor sees what a straight line from their eyes reaches through the gaps between them.
 * Lights shine through gaps the same way.
 */

/** Something that sees or shines from one floor to another. */
interface Source {
  level: number
  x: number
  y: number
  /** Feet above the ground floor. */
  z: number
  /** What it reaches on its own floor. */
  has: (x: number, y: number) => boolean
}

/** How high above the floor a point counts as seen: about the middle of a person. */
const SEEN_AT = 3
/** How high above the floor a lamp hangs. */
const LAMP = 5

/** Straight lines from floor to floor in one scene, and the lights on each. */
export class FloorLines {
  private readonly walls = new Map<number, Seg[]>()
  private readonly lamps = new Map<number, Sight['lights']>()

  constructor(
    private readonly scene: Scene,
    private readonly positions: Map<string, string> = new Map()
  ) {}

  /** Nothing on a floor is higher than just under the one above. */
  under(level: number, z: number): number {
    const up = nextFloor(this.scene, level, 1)
    return up === undefined ? z : Math.min(z, floorHeight(this.scene, up) - 0.5)
  }

  private wallsOf(level: number): Seg[] {
    let w = this.walls.get(level)
    if (!w) this.walls.set(level, (w = sightBlockers({ grid: this.scene.grid, map: onFloor(this.scene, level).map.filter((s) => !seenOver(s)) })))
    return w
  }

  lights(level: number): Sight['lights'] {
    let l = this.lamps.get(level)
    if (!l) {
      const one = onFloor(this.scene, level)
      this.lamps.set(level, (l = computeSight(one, 'dark', [], sceneLights(one, this.positions)).lights))
    }
    return l
  }

  /** Does a straight line from the source reach this point on another floor? */
  reaches(s: Source, level: number, p: Pt): boolean {
    const z = floorHeight(this.scene, level) + SEEN_AT
    const dir = level > s.level ? 1 : -1
    let at: Pt = s
    for (let on = s.level; on !== level; ) {
      const next = nextFloor(this.scene, on, dir)!
      // The floor crossed is the upper one of the two.
      const upper = dir > 0 ? next : on
      const t = (floorHeight(this.scene, upper) - s.z) / (z - s.z)
      const hole = { x: s.x + (p.x - s.x) * t, y: s.y + (p.y - s.y) * t }
      if (!seenThrough(this.scene, upper, hole.x, hole.y)) return false
      if (on === s.level ? !s.has(hole.x, hole.y) : this.wallsOf(on).some((w) => cuts(at, hole, w))) return false
      at = hole
      on = next
    }
    return !this.wallsOf(level).some((w) => cuts(at, p, w))
  }

  /** Squares between a source and a point on a floor, height counted. */
  away(s: Source, level: number, p: Pt): number {
    return Math.hypot(p.x - s.x, p.y - s.y, (floorHeight(this.scene, level) + SEEN_AT - s.z) / (this.scene.grid.feet || 5))
  }

  /** Does any light reach this point, on its own floor or through a gap? */
  lit(level: number, p: Pt): boolean {
    for (const l of this.lights(level)) if (Math.hypot(p.x - l.at.x, p.y - l.at.y) <= Math.max(l.at.bright, l.at.dim) + 1e-9 && l.rows.has(p.x, p.y)) return true
    for (const other of levelsOf(this.scene)) {
      if (other === level) continue
      for (const l of this.lights(other)) {
        const s: Source = { level: other, x: l.at.x, y: l.at.y, z: this.under(other, floorHeight(this.scene, other) + LAMP), has: (x, y) => l.rows.has(x, y) }
        if (this.away(s, level, p) <= Math.max(l.at.bright, l.at.dim) + 1e-9 && this.reaches(s, level, p)) return true
      }
    }
    return false
  }
}

export function floorsSight(
  scene: Scene,
  settings: FogSettings,
  rowsOf: (level: number) => string[],
  isViewer: (t: Token) => boolean,
  positions: Map<string, string> = new Map()
): SightNow {
  const lines = new FloorLines(scene, positions)
  const levels = levelsOf(scene)
  const floors = new Map<number, SightNow>()
  const eyes: (Source & { darkvision: number })[] = []
  for (const level of levels) {
    const one = onFloor(scene, level)
    const now = partySight(one, { ...settings, light: one.fog?.light ?? settings.light }, rowsOf(level), isViewer, positions)
    floors.set(level, now)
    one.tokens.filter(isViewer).forEach((t, i) => {
      const at = tokenCentre({ cell: positions.get(t.id) ?? t.cell, size: t.size })
      const v = now.sight.viewers[i]
      const z = floorHeight(scene, level) + groundAt(one, Math.floor(at.x), Math.floor(at.y)) + (t.elevation ?? 0) + (CREATURE_HEIGHT[t.size] ?? 6) * 0.9
      eyes.push({ level, ...at, z: lines.under(level, z), has: (x, y) => v.rows.has(x, y), darkvision: v.at.darkvision })
    })
  }
  const { cols, rows } = scene.grid
  for (const level of levels) {
    const now = floors.get(level)!
    const others = eyes.filter((e) => e.level !== level)
    const own = now.sight.viewers
    const dark = now.sight.dark
    const shining = dark && own.length > 0 && levels.some((l) => l !== level && lines.lights(l).length > 0)
    if (!others.length && !shining) continue
    const through = new Uint8Array(cols * rows)
    let any = false
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        if (now.rows[r]?.[c] === 'D') continue
        const seen = SAMPLES.some(([dx, dy]) => {
          const p = { x: c + dx, y: r + dy }
          for (const e of others) {
            if (!lines.reaches(e, level, p)) continue
            if (!dark || (e.darkvision > 0 && lines.away(e, level, p) <= e.darkvision + 1e-9) || lines.lit(level, p)) return true
          }
          // Someone on this floor sees by a light that shines in from another.
          return shining && own.some((v) => v.rows.has(p.x, p.y)) && !pointVisible(now.sight, p.x, p.y) && lines.lit(level, p)
        })
        if (!seen) continue
        through[i] = 1
        now.visible[i] = 1
        any = true
      }
    if (any) now.through = through
  }
  return { ...floors.get(0)!, floors }
}

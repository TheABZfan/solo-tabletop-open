import type { Scene } from './scene'
import { ARCANE_AREA_FORMS, type ResolvedEffect } from './effects'
import { heightWalls } from './cover'
import { RowSpans, segDistance, visibilityPolygon, type Pt, type Seg } from './sight'

/**
 * How walls stop an area effect, by the rule both games share: a place is out of the area when every straight line
 * to it from the point of origin is blocked. Nothing spreads round corners. A fence, a hedge or an open door stops nothing.
 */

/** Walls lower than this (feet) don't stop a blast: it washes over them. */
const BLAST_WALL = 8

/** On a map with several floors, pass the scene as that floor sees it (onFloor). */
const blastWalls = (scene: Pick<Scene, 'grid' | 'map'>): Seg[] => heightWalls(scene).filter((w) => !w.gives && w.h >= BLAST_WALL)

/** Points tested in each square: a square is reached when any of them is. */
const SAMPLES: [number, number][] = [
  [0.5, 0.5],
  [0.15, 0.15],
  [0.85, 0.15],
  [0.15, 0.85],
  [0.85, 0.85]
]

/** Kinetic, martial, bardic and feature forms that fill an area, and where their area starts. */
const AREA_FORMS: Record<string, 'from' | 'to'> = { tide: 'from', hurricane: 'from', anthem: 'from', bless: 'from', snow: 'to', rain: 'to', splash: 'to' }

/** The points an area effect spreads from (none for an effect that is not an area). */
export function blastOrigins(e: ResolvedEffect): Pt[] {
  switch (e.recipe) {
    case 'burst':
    case 'pillar':
      return [e.to]
    case 'nova':
    case 'cone':
    case 'beam':
      return [e.from]
    case 'storm':
      return e.points?.length ? e.points : [e.to]
    case 'arcane':
      if (e.form === 'wave' || (e.form === 'prism' && !e.twin)) return [e.from]
      return e.form && ARCANE_AREA_FORMS.includes(e.form) ? [e.to] : []
    case 'kinetic':
    case 'martial':
    case 'bardic':
    case 'feature': {
      const at = e.form ? AREA_FORMS[e.form] : undefined
      return at ? [e[at]] : []
    }
    default:
      return []
  }
}

/** How far from its origin an effect reaches at most, in squares. */
const reachOf = (e: ResolvedEffect): number => (e.recipe === 'cone' || e.recipe === 'beam' || e.form === 'tide' || e.form === 'wave' || e.form === 'prism' ? (e.length || Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y)) + 1 : e.radius + 1)

export interface Blast {
  /** What each origin reaches, as a polygon in squares (for drawing only that much of the effect). */
  clip: Pt[][]
  /** Does the effect reach this square? */
  reaches(c: { col: number; row: number }): boolean
}

/** How much of a line `length` squares long from a toward b is clear before a wall (a fraction, 1 when all of it is). */
export function clearTo(a: Pt, b: Pt, length: number, scene: Pick<Scene, 'grid' | 'map'>): number {
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  if (d < 1e-6) return 1
  const dx = ((b.x - a.x) / d) * length
  const dy = ((b.y - a.y) / d) * length
  let best = 1
  for (const w of blastWalls(scene)) {
    const sx = w.b.x - w.a.x
    const sy = w.b.y - w.a.y
    const den = dx * sy - dy * sx
    if (Math.abs(den) < 1e-12) continue
    const t = ((w.a.x - a.x) * sy - (w.a.y - a.y) * sx) / den
    const u = ((w.a.x - a.x) * dy - (w.a.y - a.y) * dx) / den
    if (t > 1e-6 && t < best && u >= -1e-9 && u <= 1 + 1e-9) best = t
  }
  return best
}

/** What is left of an area of radius R round these points once walls stop it; undefined when no wall is near. */
export function wallReach(origins: Pt[], R: number, scene: Pick<Scene, 'grid' | 'map'>): Blast | undefined {
  if (!origins.length) return undefined
  const walls = blastWalls(scene)
  if (!origins.some((o) => walls.some((w) => segDistance(o, w) <= R))) return undefined
  // The picture (a shock ring, the light of it) runs a good way past the area itself.
  const far = R * 2.5 + 2
  const clip = origins.map((o) => visibilityPolygon(o, walls.filter((w) => segDistance(o, w) <= far), scene.grid))
  const spans = clip.map((p) => new RowSpans(p))
  return { clip, reaches: (c) => spans.some((s) => SAMPLES.some(([dx, dy]) => s.has(c.col + dx, c.row + dy))) }
}

/** What walls leave of an effect; undefined when no wall is near enough to matter, or it is not an area. */
export const blastReach = (e: ResolvedEffect, scene: Pick<Scene, 'grid' | 'map'>): Blast | undefined => wallReach(blastOrigins(e), reachOf(e), scene)

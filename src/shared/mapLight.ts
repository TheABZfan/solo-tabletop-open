import type { AuraView } from './auras'
import { parseCell } from './grid'
import { sizeSquares, type TokenSize } from './geometry'
import type { TimeOfDay, Weather } from './places'
import { objectDef } from './mapObjects'
import type { SceneView, Shape } from './scene'
import { objectBox } from './sight'

/** The light on a battlemap: how each hour and each weather colours it, where the shadows fall, and what shines. */

export type RGB = [number, number, number]

export interface Hour {
  /** The light under the open sky, 0 to 1 a colour. */
  sky: RGB
  /** The light that comes into a house (windows by day, embers by night). */
  room: RGB
  /** How far a shadow falls for a wall's height, in squares. */
  fall: { x: number; y: number }
  /** How dark the sun's or the moon's shadows are. */
  shadow: number
}

/** The light in a dungeon, a cave or a cellar, where no hour reaches: only a floor under the lamps, so everything can be read. */
export const UNDERGROUND: RGB = [0.53, 0.55, 0.64]

export const HOURS: Record<TimeOfDay, Hour> = {
  dawn: { sky: [0.95, 0.8, 0.74], room: [0.66, 0.6, 0.62], fall: { x: -2.3, y: 0.75 }, shadow: 0.4 },
  day: { sky: [1, 0.985, 0.95], room: [0.84, 0.8, 0.74], fall: { x: 0.8, y: 0.55 }, shadow: 0.42 },
  dusk: { sky: [0.97, 0.72, 0.54], room: [0.72, 0.62, 0.57], fall: { x: 2.5, y: 0.85 }, shadow: 0.42 },
  night: { sky: [0.4, 0.47, 0.68], room: [0.36, 0.38, 0.52], fall: { x: 0.9, y: 0.7 }, shadow: 0.22 }
}

/** What the weather does to the light: a tint, and how much of the sun's shadow is left. */
const SKIES: Record<Weather, { tint: RGB; sun: number }> = {
  clear: { tint: [1, 1, 1], sun: 1 },
  heat: { tint: [1, 0.97, 0.88], sun: 1.1 },
  wind: { tint: [0.98, 0.98, 0.98], sun: 0.9 },
  cloudy: { tint: [0.88, 0.9, 0.94], sun: 0.35 },
  fog: { tint: [0.9, 0.92, 0.95], sun: 0 },
  'light rain': { tint: [0.82, 0.87, 0.94], sun: 0.15 },
  'heavy rain': { tint: [0.7, 0.76, 0.86], sun: 0 },
  storm: { tint: [0.6, 0.66, 0.79], sun: 0 },
  snow: { tint: [0.93, 0.96, 1], sun: 0.2 },
  blizzard: { tint: [0.78, 0.84, 0.94], sun: 0 },
  sandstorm: { tint: [0.95, 0.78, 0.56], sun: 0 }
}

const times = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
const most = (a: RGB, b: RGB): RGB => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])]

/**
 * The light on a floor. A map whose fog is `dark` is already black where nothing shines, so the hour only tints it:
 * what a creature with darkvision sees stays readable.
 */
export function daylight(time: TimeOfDay = 'day', weather: Weather = 'clear', fog?: 'bright' | 'dim' | 'dark'): Hour {
  // The GM made it dark out there, whatever the clock says.
  const h = HOURS[fog === 'dark' && time === 'day' ? 'night' : time]
  const w = SKIES[weather]
  const least: RGB = fog === 'dark' ? [0.46, 0.5, 0.66] : fog === 'dim' ? [0.44, 0.49, 0.66] : [0.35, 0.41, 0.59]
  return { sky: most(times(h.sky, w.tint), least), room: most(h.room, least), fall: h.fall, shadow: h.shadow * w.sun }
}

export interface Lamp {
  x: number
  y: number
  /** How far it reaches, in squares. */
  r: number
  color: RGB
  power: number
  /** The token that carries it: it throws no shadow in its own light. */
  by?: string
  /** A flame, which breathes a little. */
  flame?: boolean
}

const WARM: RGB = [1, 0.66, 0.33]

/** Things on a map that shine by themselves. */
const SHINES: Record<string, { color: RGB; r: number; power: number; flame?: boolean }> = {
  hearth: { color: [1, 0.6, 0.28], r: 5.5, power: 0.95, flame: true },
  campfire: { color: [1, 0.58, 0.25], r: 6.5, power: 1, flame: true },
  brazier: { color: [1, 0.62, 0.3], r: 5.5, power: 0.95, flame: true },
  'lamp-post': { color: [1, 0.74, 0.42], r: 5, power: 0.85, flame: true },
  crystals: { color: [0.32, 0.72, 1], r: 3, power: 0.6 },
  mushrooms: { color: [0.4, 0.85, 0.7], r: 1.8, power: 0.35 }
}

const hex = (c: string | undefined, or: RGB): RGB => (c && /^#[0-9a-f]{6}$/i.test(c) ? [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255] : or)

/** The lamps, fires and glowing things that stay where the map has them. */
export function mapLamps(scene: { grid: { feet?: number }; map: Shape[] }): Lamp[] {
  const feet = scene.grid.feet || 5
  const out: Lamp[] = []
  for (const sh of scene.map) {
    try {
      if (sh.type !== 'light') continue
      const c = parseCell(sh.cell)
      const color = hex(sh.color, WARM)
      out.push({ x: c.col + 0.5, y: c.row + 0.5, r: Math.max(2.5, Math.min(14, ((sh.bright + sh.dim) / feet) * 1.05)), color, power: 0.95, flame: color[0] >= color[2] })
    } catch {
      // a bad one gives no light
    }
  }
  for (const sh of scene.map) {
    try {
      if (sh.type !== 'object') continue
      const own = sh.broken ? undefined : (SHINES[sh.what] ?? objectDef(sh.what).shines)
      const s = own && sh.color && !own.flame ? { ...own, color: hex(sh.color, own.color) } : own
      if (!s) continue
      const b = objectBox(sh)
      // A hearth shines out of its mouth, not into the wall behind it. One the GM also lit with a light shape has it already.
      const out_ = sh.what === 'hearth' ? b.h * 0.62 : 0
      const at = { x: b.cx - Math.sin(b.rot) * out_, y: b.cy + Math.cos(b.rot) * out_ }
      if (out.some((l) => l.flame && l.power > 0.9 && Math.hypot(l.x - b.cx, l.y - b.cy) < 1.1 && s.flame)) continue
      out.push({ ...at, r: s.r, color: s.color, power: s.power, flame: s.flame })
    } catch {
      // skip a bad one
    }
  }
  return out
}

/** Lights that move: carried by tokens, shining round spells, and those of creatures they can't see. */
export function movingLamps(scene: Pick<SceneView, 'tokens' | 'auras' | 'fog'>, at: (id: string) => { x: number; y: number } | null): Lamp[] {
  const out: Lamp[] = []
  const reach = (l: { bright: number; dim: number }): number => Math.max(2, Math.min(16, Math.max(l.bright, l.dim) * 1.05))
  for (const t of scene.tokens) {
    if (!t.light) continue
    const c = parseCell(t.cell)
    const n = sizeSquares(t.size as TokenSize)
    const p = at(t.id) ?? { x: c.col + n / 2, y: c.row + n / 2 }
    out.push({ ...p, r: reach(t.light), color: hex(t.light.color, WARM), power: 0.95, by: t.id, flame: !t.light.color })
  }
  for (const a of (scene.auras ?? []) as AuraView[]) {
    if (!a.light) continue
    const p = (a.token ? at(a.token) : null) ?? { x: a.x, y: a.y }
    out.push({ ...p, r: reach(a.light), color: hex(a.color, [1, 0.95, 0.8]), power: 0.8, by: a.token })
  }
  for (const l of scene.fog?.otherLights ?? []) out.push({ x: l.x, y: l.y, r: reach(l), color: hex(l.color, WARM), power: 0.9 })
  return out
}

/** How much of a lamp's light is left at a part of its reach (0 at the lamp, 1 where it ends). */
export const FALLOFF: [number, number][] = [[0, 1], [0.18, 0.84], [0.4, 0.48], [0.7, 0.15], [1, 0]]
export function fades(t: number): number {
  for (let i = 1; i < FALLOFF.length; i++) {
    const [a, x] = FALLOFF[i - 1]
    const [b, y] = FALLOFF[i]
    if (t <= b) return x + ((y - x) * (t - a)) / (b - a)
  }
  return 0
}

/** A creature's own light on its picture: never so dark that it can't be made out. */
export function tokenLight(l: RGB): RGB {
  const up = (v: number): number => Math.min(1, 0.46 + 0.58 * v)
  return [up(l[0]), up(l[1]), up(l[2])]
}


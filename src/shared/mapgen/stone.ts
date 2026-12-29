/** What a dungeon, a cave or a stone building is made of: the finished map is given its stone, colours and all. */
import type { ObjectName } from '../mapObjects'
import { BUILDING_STONES, STUFFS, fillName } from '../mapStuff'
import type { SceneInput, Shape } from '../scene'
import type { Rng } from './rng'

/** Stones a map gets by itself; the grand and the strange ones are for the GM to ask for. */
const COMMON = ['sandstone', 'limestone', 'granite', 'slate', 'basalt', 'mossy-stone', 'red-sandstone', 'brick']
const CUT = new Set<ObjectName>(['pillar', 'broken-pillar', 'fallen-pillar', 'statue', 'altar', 'sarcophagus', 'well', 'fountain', 'pedestal', 'obelisk', 'shrine', 'throne'])
const RAW = new Set<ObjectName>(['boulder', 'rocks', 'stone', 'rubble', 'stalagmite', 'rock-spire', 'standing-stone'])

/** About half of all dungeons and caves stay grey. */
export const pickStone = (rng: Rng): string | undefined => (rng.chance(0.45) ? undefined : rng.pick(COMMON))

/** The same colour, no brighter than a floor should be: light stone would drown the tokens on it. */
function dim(hex: string, most: number): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const k = Math.min(1, most / ((c[0] * 3 + c[1] * 6 + c[2]) / 10))
  return `#${c.map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('')}`
}

export function restone(scene: SceneInput, stone: string): void {
  const own = STUFFS[stone as keyof typeof STUFFS]?.color ?? '#7d4a38'
  const rock = BUILDING_STONES[stone].rock
  const floor = dim(own, 124)
  const wild = scene.background === 'rock' || scene.background === 'grass'
  const change = (map: Shape[]): Shape[] =>
    map.map((s): Shape => {
      if (s.type === 'line') {
        if ((s.kind ?? 'wall') !== 'wall' || s.fill || (s.style && s.style !== 'wall' && s.style !== 'rough')) return s
        return { ...s, fill: s.style === 'rough' ? rock : stone }
      }
      if (s.type === 'object') return s.fill || s.color ? s : CUT.has(s.what) ? { ...s, fill: stone } : RAW.has(s.what) && wild ? { ...s, fill: rock } : s
      if (s.type !== 'rect' && s.type !== 'circle' && s.type !== 'polygon') return s
      const name = fillName(s.fill)
      if (name === 'rock') return { ...s, fill: rock }
      if (s.kind !== 'floor' && s.kind !== undefined) return s
      return name === 'flagstone' ? { ...s, fill: `${stone}${floor}` } : name === 'stone' || name === 'cobble' ? { ...s, fill: `${name}${floor}` } : s
    })
  scene.map = change(scene.map as Shape[])
  if (scene.floors) scene.floors = scene.floors.map((f) => ({ ...f, map: change(f.map as Shape[]) }))
  if (scene.background === 'rock') scene.background = rock
}

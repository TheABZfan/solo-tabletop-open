import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRIDGES, BRIDGE_STYLES, bridgeOf, layBridges, mustCross } from '../../src/shared/bridges'
import { areaHas } from '../../src/shared/movement'
import { LINE_STYLES, OBJECT_DEFS } from '../../src/shared/mapObjects'
import { BUILDING_STONES, STUFF_NAMES } from '../../src/shared/mapStuff'
import { TERRAIN_NAMES } from '../../src/shared/terrain'
import { SceneSchema, type Shape } from '../../src/shared/scene'

const ground = { grid: { cols: 20, rows: 14 }, background: 'grass' }
const river: Shape = { type: 'rect', from: 'A6', to: 'T9', kind: 'water', fill: 'water', depth: 8 }
const lay = (o: object, under: Shape[] = [river], more = {}) => layBridges([...under, { type: 'bridge', ...o } as never], { ...ground, ...more })
const deck = (m: Shape[]): Shape[] => m.filter((s) => !!bridgeOf(s))
const on = (m: Shape[], x: number, y: number): boolean => deck(m).some((s) => areaHas(s, x, y))

describe('bridges', () => {
  it('rest on both banks however short they are drawn, straight or slanting, and hold their rails', () => {
    for (const style of BRIDGE_STYLES) {
      const { map, words } = lay({ from: 'H6', to: 'H9', style })
      SceneSchema.parse({ schemaVersion: 1, tokens: [], id: 'x', name: 'X', grid: { ...ground.grid, feet: 5 }, map })
      expect([3.5, 4.5, 9.5, 10.5].map((y) => on(map, 7.5, y)), style).toEqual([false, true, true, false])
      expect(words, style).toContain('H5 to H10')
      expect(map.filter((s) => s.type === 'line').length, style).toBe(BRIDGES[style].rail ? 2 : 0)
    }
    // Slanting: both ends of the middle line stand on dry ground.
    const { map } = lay({ from: 'F6', to: 'K9', width: 2, style: 'wood' })
    const wet = mustCross({ ...ground, map: [river] })
    const pts = (deck(map)[0] as { points: [number, number][] }).points
    for (const p of pts) expect(wet(...p), `${p}`).toBe(false)
  })

  it('can be broken, cross a drop or an upper floor, and says when there is nothing to cross', () => {
    const { map } = lay({ from: 'H6', to: 'H9', style: 'rope', broken: true, gap: 2 })
    expect(deck(map)).toHaveLength(2)
    expect([4.5, 7, 9.5].map((y) => on(map, 7.5, y))).toEqual([true, false, true])
    const chasm: Shape = { type: 'rect', from: 'F1', to: 'J14', kind: 'void' }
    expect(on(lay({ from: 'F4', to: 'J4', style: 'log' }, [chasm]).map, 10.5, 3.5)).toBe(true)
    const ledges: Shape[] = [{ type: 'rect', from: 'A1', to: 'E14' }, { type: 'rect', from: 'K1', to: 'T14' }]
    expect(on(lay({ from: 'F4', to: 'J4' }, ledges, { background: undefined, upper: true }).map, 10.5, 3.5)).toBe(true)
    expect(lay({ from: 'B2', to: 'B4' }).words).toContain('no water or drop')
  })

  it('and everything else there is to draw with stands in the GM guide', () => {
    const guide = readFileSync('systems/dnd5e-2024/guide/maps.md', 'utf8')
    const missing = [...Object.keys(OBJECT_DEFS), ...LINE_STYLES, ...STUFF_NAMES, ...BRIDGE_STYLES, ...TERRAIN_NAMES, ...Object.keys(BUILDING_STONES)].filter((n) => !new RegExp(`(?<![\\w-])${n}(?![\\w-])`).test(guide))
    expect(missing).toEqual([])
  })
})

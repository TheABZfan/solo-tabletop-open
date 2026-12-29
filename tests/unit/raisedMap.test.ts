import { describe, expect, it } from 'vitest'
import { MAP_STYLES, generateMap } from '../../src/shared/mapgen'
import { CONDITIONS } from '../../src/shared/mapgen/moods'
import { LINE_STYLES, OBJECT_DEFS } from '../../src/shared/mapObjects'
import { STRIDE, isLifted, raiseMap, solidRock, type Mesh3 } from '../../src/shared/raise'
import { buildingAt, buildingsOn, houseShows, roofMesh, turnRoof, underSky } from '../../src/shared/roofs'
import { UNDERGROUND, daylight, mapLamps, tokenLight } from '../../src/shared/mapLight'
import { TIMES, WEATHER } from '../../src/shared/places'
import { SceneSchema, mapForPlayer, type Shape } from '../../src/shared/scene'

const made = (style: (typeof MAP_STYLES)[number]) => SceneSchema.parse(generateMap({ style, id: 'x', name: 'X', seed: 'b', time: 'day' }).levels[0].scene)
const sound = (m: Mesh3): boolean => m.v.length % STRIDE === 0 && m.i.length % 3 === 0 && m.v.every(Number.isFinite) && m.i.every((k) => k >= 0 && k < m.v.length / STRIDE)

/** A house of boards on a green: C3 to H7, a door in the south wall. */
const hut: Shape[] = [
  { type: 'rect', from: 'C3', to: 'H7', kind: 'floor', fill: 'planks' },
  { type: 'line', points: ['C3', 'I3', 'I8', 'C8', 'C3'], style: 'timber' },
  { type: 'door', cell: 'E7', side: 's', open: false }
]
const green = { grid: { cols: 20, rows: 14, feet: 5 }, background: 'grass', map: hut, tokens: [] }

describe('raised battlemaps', () => {
  it('raises every kind of map without a broken mesh, and knows which lie under the sky', () => {
    const covered = new Set(['dungeon', 'cave', 'crypt', 'sewer', 'mine'])
    for (const style of MAP_STYLES) {
      const s = made(style)
      const r = raiseMap(s)
      for (const [name, m] of Object.entries(r)) if (m) expect(sound(m as Mesh3), `${style} ${name}`).toBe(true)
      expect(underSky(s, s.look?.sky), style).toBe(!covered.has(style) && style !== 'underdark')
      if (covered.has(style)) expect(solidRock(s), style).toBeTruthy()
      // What the years or a fight leave lies on the floors, not in the rock.
      if (covered.has(style)) for (const condition of CONDITIONS) expect(solidRock(SceneSchema.parse(generateMap({ style, id: 'x', name: 'X', seed: 'b', condition }).levels[0].scene)), `${style} ${condition}`).toBeTruthy()
      for (const b of underSky(s) ? buildingsOn(s) : []) expect(sound(roofMesh(s.grid, b, 0)), `${style} roof ${b.id}`).toBe(true)
    }
    expect(isLifted({ type: 'object', cell: 'C3', what: 'tree' })).toBe(true)
    // Every thing, line and stone there is, in a colour of its own.
    const map = [
      ...Object.keys(OBJECT_DEFS).map((what) => ({ type: 'object', cell: 'F6', what, fill: 'rock#a4553a' })),
      ...LINE_STYLES.flatMap((style) => ['marble', 'brick#8a8f98', '#335577'].map((fill) => ({ type: 'line', points: [[2, 2], [9, 2], [9, 7]], style, fill })))
    ] as Shape[]
    for (const sh of map) for (const m of Object.values(raiseMap({ ...green, map: [sh] }))) if (m) expect(sound(m as Mesh3), JSON.stringify(sh)).toBe(true)
  })

  it('finds houses, their doors and not the yards between them', () => {
    expect(buildingsOn(made('village')).length).toBeGreaterThan(1)
    expect(buildingsOn(made('forest'))).toEqual([])
    const [house, ...more] = buildingsOn(green)
    expect(more).toEqual([])
    expect(house).toMatchObject({ id: 'C3', walls: 'timber', doors: [{ x: 4.5, y: 7, nx: 0, ny: 1 }] })
    expect([house.has(4.5, 5.5), house.has(4.5, 8.5)]).toEqual([true, false])
    // A walled garden has no roof.
    expect(buildingsOn({ ...green, map: [{ ...hut[0], fill: 'grass' } as Shape, ...hut.slice(1)] })).toEqual([])
    // In the fog a house shows once a spot near it is known.
    const cells = (at: number): string[] => Array.from({ length: 14 }, (_, y) => (y === 5 ? '.'.repeat(at) + 'L' + '.'.repeat(19 - at) : '.'.repeat(20)))
    expect([houseShows({ ...green, fog: { cells: cells(18) } }, house), houseShows({ ...green, fog: { cells: cells(10) } }, house)]).toEqual([false, true])
  })

  it('turns one roof or all of them', () => {
    const two = { ...green, map: [...hut, ...hut.map((sh) => JSON.parse(JSON.stringify(sh).replace(/"([CHEI])(\d)"/g, (_m, c: string, n: string) => `"${String.fromCharCode(c.charCodeAt(0) + 8)}${n}"`)) as Shape)] }
    expect(buildingsOn(two).map((b) => b.id)).toEqual(['C3', 'K3'])
    const one = turnRoof(two, undefined, false, 'D5')
    expect(one.open).toEqual(['C3'])
    expect(turnRoof(two, one, true, 'G6').open).toBeUndefined()
    const none = turnRoof(two, one, false)
    expect(none).toMatchObject({ roofs: 'off', open: undefined })
    // Putting one back leaves the other off.
    expect(turnRoof(two, none, true, 'C3')).toMatchObject({ roofs: 'on', open: ['K3'] })
    expect(buildingAt(two, 'A1')).toBeUndefined()
  })

  it('hides a secret door in a wall like the one round it', () => {
    const map = mapForPlayer([hut[1], { type: 'door', cell: 'E3', side: 'n', open: false, secret: true }])
    expect(map[1]).toMatchObject({ type: 'line', kind: 'wall', style: 'timber', width: 0.2 })
  })

  it('never makes any hour so dark that a map cannot be read, and lamps warm it', () => {
    const bright = (c: readonly number[]): number => (c[0] + c[1] + c[2]) / 3
    for (const t of TIMES) for (const w of WEATHER) for (const fog of [undefined, 'dim', 'dark'] as const) expect(bright(daylight(t, w, fog).sky), `${t} ${w}`).toBeGreaterThan(0.4)
    expect(bright(daylight('night').sky)).toBeLessThan(bright(daylight('dusk').sky))
    expect(bright(tokenLight([...UNDERGROUND]))).toBeGreaterThan(bright(UNDERGROUND))
    // A fire burns next to blue crystals too, but not twice where the GM lit it himself.
    const by = (color?: string): number => mapLamps({ grid: { feet: 5 }, map: [{ type: 'light', cell: 'E5', bright: 5, dim: 10, ...(color ? { color } : {}) }, { type: 'object', cell: 'E5', what: 'campfire' }] }).length
    expect([by('#7fd4ff'), by()]).toEqual([2, 1])
    expect(mapLamps({ grid: { feet: 5 }, map: [{ type: 'light', cell: 'C3', bright: 20, dim: 20 }, { type: 'object', cell: 'E5', what: 'campfire' }] }).length).toBe(2)
  })
})

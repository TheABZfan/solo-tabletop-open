import { describe, expect, it } from 'vitest'
import { mapFaults, settledWords, settleMap } from '../../src/shared/mapSettle'
import { generateMap, MAP_STYLES } from '../../src/shared/mapgen'
import type { Shape } from '../../src/shared/scene'

const grid = { cols: 12, rows: 10 }
/** A room from B2 to F6 with a door in its east wall at F4. */
const room: Shape[] = [
  { type: 'line', points: ['B2', 'G2', 'G7', 'B7', 'B2'] },
  { type: 'door', cell: 'F4', side: 'e', open: false }
]
const put = (o: object): Shape => ({ type: 'object', ...o }) as Shape
const kinds = (m: Shape[], upper = false): string[] => mapFaults(m, grid, upper).map((f) => f.kind)

describe('battlemaps: objects stand where they can', () => {
  it('finds what stands in a wall, a doorway, water, a drop, another object or off the map (and 5 more)', () => {
    // finds what stands in a wall, a doorway, water, a drop, another object or off the map
    {
      expect(kinds([...room, put({ what: 'table', cell: 'F2' })])).toEqual(['in a wall'])
      expect(kinds([...room, put({ what: 'barrel', cell: 'F4' })])).toEqual(['in a doorway'])
      const river: Shape = { type: 'rect', from: 'H1', to: 'I10', kind: 'water', fill: 'water' }
      expect(kinds([river, put({ what: 'cart', cell: 'H4' })])).toEqual(['in the water'])
      // A bridge over it is dry, a boat is at home in it, and a tree may stand in the shallows.
      expect(kinds([river, { type: 'rect', from: 'H4', to: 'I5', fill: 'planks' }, put({ what: 'cart', cell: 'H4' }), put({ what: 'rowboat', cell: 'I7' })])).toEqual([])
      expect(kinds([{ ...river, terrain: 'shallow-water' } as Shape, put({ what: 'tree', cell: 'H4' })])).toEqual([])
      expect(kinds([put({ what: 'pine', cell: 'C3' }), put({ what: 'cart', cell: 'C3' })])).toEqual(['in another'])
      expect(kinds([put({ what: 'table', cell: 'L10' })])).toEqual(['off the map'])
      // On an upper floor, what isn't drawn isn't there.
      expect(kinds([{ type: 'rect', from: 'B2', to: 'F6' }, put({ what: 'barrel', cell: 'C3' }), put({ what: 'barrel', cell: 'H8' })], true)).toEqual(['over a drop'])
    }

    // lets chairs under tables, things on rugs and a shelf against a wall
    expect(kinds([...room, put({ what: 'rug', cell: 'C3' }), put({ what: 'table', cell: 'C4' }), put({ what: 'chair', cell: 'C4' }), put({ what: 'shelf', cell: 'B2' })])).toEqual([])

    // moves a thing to the nearest free square in the same room, its light with it, and says so
    {
      const r = settleMap([...room, put({ what: 'brazier', cell: 'F4' }), { type: 'light', cell: 'F4', bright: 20, dim: 20 }, put({ what: 'barrel', cell: 'C5' })], grid)
      expect(mapFaults(r.map, grid)).toEqual([])
      const [brazier, light, barrel] = r.map.slice(2) as { cell: string }[]
      expect(['E4', 'F3', 'F5']).toContain(brazier.cell)
      expect(light.cell).toBe(brazier.cell)
      expect(barrel.cell).toBe('C5')
      expect(settledWords(r)).toMatch(/brazier F4 to \w\d \(it stood in the doorway\)/)
    }

    // a bridge as wide as its water is carried onto both banks; what already rests on land, a jetty and a walled floor stay
    {
      const river: Shape = { type: 'polygon', points: ['E1', 'G1', 'G11', 'E11'], kind: 'water', terrain: 'water' }
      const span = (from: string, to: string, more: Shape[] = []): string => {
        const s = settleMap([river, { type: 'rect', from, to, fill: 'planks' }, ...more], grid).map[1] as { from: string; to: string }
        return `${s.from}-${s.to}`
      }
      expect(span('E4', 'F5')).toBe('D4-G5')
      expect(span('D4', 'F5')).toBe('D4-G5')
      expect(span('D4', 'G5')).toBe('D4-G5')
      expect(span('D4', 'E5')).toBe('D4-E5')
      expect(span('E4', 'F5', [{ type: 'line', points: ['E4', 'E6'] }])).toBe('E4-F5')
      expect(settledWords(settleMap([river, { type: 'rect', from: 'E4', to: 'F5', fill: 'planks', says: 'a plank bridge' }, { type: 'line', points: ['E4', 'E6'] }], grid))).toMatch(/end of the bridge at E4/)
      expect(settledWords(settleMap([river, { type: 'rect', from: 'E4', to: 'F5', fill: 'planks' }], grid))).toMatch(/rest on the bank: D4-G5/)
    }

    // leaves alone what must stay: exact, linked, and what was there before
    {
      const m = [...room, put({ what: 'crate', cell: 'F4', exact: true }), put({ what: 'ladder', cell: 'F4', to: { floor: 1 } }), put({ what: 'barrel', cell: 'F4' })]
      const r = settleMap(m, grid, { only: (i) => i !== 4 })
      expect(r.map).toEqual(m)
      expect(settledWords(r)).toBe('')
    }

    // makes a tree give way to a grave, and keeps off the squares it is told to
    {
      const r = settleMap([put({ what: 'pine', cell: 'D4' }), put({ what: 'grave', cell: 'D4' })], grid, { avoid: ['B4', 'C4', 'E4', 'F4'] })
      expect((r.map[1] as { cell: string }).cell).toBe('D4')
      expect(r.moved.map((x) => x.what)).toEqual(['pine'])
      expect(mapFaults(r.map, grid)).toEqual([])
    }

    // says when there is no free square near, or leaves it out when asked to
    {
      const sea: Shape = { type: 'rect', from: 'A1', to: 'L10', kind: 'water', fill: 'water' }
      const m = [sea, put({ what: 'cart', cell: 'E5' }), { type: 'light', cell: 'E5', bright: 20, dim: 20 } as Shape]
      expect(settledWords(settleMap(m, grid))).toMatch(/no free square near: cart at E5 stands in the water/)
      expect(settleMap(m, grid, { drop: true }).map).toEqual([sea])
    }
  })

  it('the map generator misplaces nothing, in any style, on any floor', () => {
    for (const style of MAP_STYLES)
      for (const seed of [1, 8, 15])
        for (const l of generateMap({ style, id: 'a', name: 'A', seed, size: 'medium', dressing: 'full', floors: 2 }).levels) {
          const s = l.scene
          const all = [mapFaults(s.map as Shape[], s.grid), ...(s.floors ?? []).map((f) => mapFaults(f.map as Shape[], s.grid, true))]
          expect(all.flat(), `${style} ${seed}`).toEqual([])
        }
  })
})

import { describe, expect, it } from 'vitest'
import { SceneSchema, sceneView, type Shape } from '../../src/shared/scene'
import { nameAt } from '../../src/shared/mapNames'
import { computeSight, pointVisible } from '../../src/shared/sight'
import { MoveError, planRoute } from '../../src/shared/movement'

const scene = (map: unknown[], tokens: unknown[] = [], background = 'grass') =>
  SceneSchema.parse({ schemaVersion: 1, id: 's', name: 'S', grid: { cols: 20, rows: 10 }, background, map, tokens })
const area = (from: string, to: string, o: object = {}): object => ({ type: 'rect', from, to, ...o })

describe('ground the player can tell apart', () => {
  it("names the ground from the kind, the depth or the GM's private words, and never sends the words (and 1 more)", () => {
    // names the ground from the kind, the depth or the GM's private words, and never sends the words
    {
      const v = sceneView(
        scene([
          area('A1', 'B2', { kind: 'water', fill: 'water', note: 'knee-deep shallows by the ford' }),
          area('C1', 'D2', { kind: 'water', fill: 'water', depth: 8 }),
          area('F1', 'G2', { kind: 'difficult', fill: '#445533', note: 'thick brambles, 1d4 slashing' }),
          area('I1', 'J2', { terrain: 'mud', says: 'it sucks at your boots' }),
          area('L1', 'M2', { kind: 'difficult', fill: 'dirt', note: 'hidden pit trap, DC 15', elevation: -20, depth: 20 })
        ])
      )
      expect(v.map.slice(0, 4).map((s) => ('terrain' in s ? s.terrain : null))).toEqual(['shallow-water', 'deep-water', 'brambles', 'mud'])
      expect(JSON.stringify(v)).not.toMatch(/DC 15|1d4|knee-deep/)
      expect(nameAt(v, 2.5, 0.5)).toEqual({ title: 'Deep water, 8 ft deep', says: 'too deep to wade easily' })
      expect(nameAt(v, 8.5, 0.5)?.says).toBe('it sucks at your boots')
      // A pit he hasn't found looks and reads like the ground round it.
      expect(nameAt(v, 11.5, 0.5)).toEqual({ title: 'Bare earth' })
      expect(nameAt(v, 15, 8)).toEqual({ title: 'Grass' })
    }

    // one river, one depth: water with no words of its own takes that of the water it touches
    {
      const v = sceneView(scene([area('A1', 'E3', { fill: 'water', kind: 'water', note: 'deep river' }), area('F1', 'J3', { fill: 'water', kind: 'water' })]))
      expect(v.map.map((s) => (s as { terrain?: string }).terrain)).toEqual(['deep-water', 'deep-water'])
    }
  })
})

describe('low walls', () => {
  const wall = (o: object): Shape => ({ type: 'line', points: ['A5', 'U5'], kind: 'wall', ...o }) as Shape
  const sees = (o: object): boolean => pointVisible(computeSight(scene([wall(o)]), 'bright', [{ x: 5.5, y: 6.5, darkvision: 0 }], []), 5.5, 1.5)

  it('are seen over (5 ft or less, fences and railings), named as such, and still stop a walk; a secret door reads as plain wall', () => {
    // are seen over (5 ft or less, fences and railings), named as such, and still stop a walk
    {
      expect([sees({ height: 3 }), sees({ height: 5 }), sees({ style: 'fence' }), sees({ style: 'railing' }), sees({ height: 6 }), sees({})]).toEqual([true, true, true, true, false, false])
      const low = scene([wall({ height: 3 })])
      expect(nameAt(low, 5.5, 4)).toEqual({ title: 'Low wall, 3 ft', says: 'you can see over it, but not walk through' })
      expect(nameAt(scene([wall({})]), 5.5, 4)).toEqual({ title: 'Wall', says: 'blocks your sight and your way' })
      expect(() => planRoute(low, { id: 'a', name: 'A', cell: 'F7', size: 'medium' }, ['F2'])).toThrow(MoveError)
    }

    // a secret door reads as plain wall
    {
      const v = sceneView(scene([wall({}), { type: 'door', cell: 'F5', side: 'n', secret: true }]))
      expect(nameAt(v, 5.5, 4)).toEqual(nameAt(v, 8.5, 4))
    }
  })
})

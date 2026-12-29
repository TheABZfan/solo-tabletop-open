import { describe, expect, it } from 'vitest'
import { marchWaits, MoveError, planRoute, reachWithin, walkFeet, type MoveScene } from '../../src/shared/movement'
import type { Shape } from '../../src/shared/scene'

const tok = (id: string, cell: string, size = 'medium', extra: Record<string, unknown> = {}) => ({ id, name: id, cell, size, ...extra })

/** Two 5 × 5 rooms joined by a one-square corridor (row 3, columns F to H), with a door at the far end. */
function rooms(door: { open?: boolean; locked?: boolean } = { open: true }): MoveScene {
  const map: Shape[] = [
    // West room A1–E5, east room I1–M5; corridor F3–H3.
    { type: 'line', points: ['A1', 'F1', 'F3', 'I3', 'I1', 'N1', 'N6', 'I6', 'I4', 'F4', 'F6', 'A6', 'A1'] } as Shape,
    { type: 'door', cell: 'H3', side: 'e', open: !!door.open, locked: door.locked } as Shape
  ]
  return { grid: { cols: 14, rows: 6 }, map, tokens: [] }
}

describe('planRoute', () => {
  it('walks round a wall instead of through it, via the corridor (and 5 more)', () => {
    // walks round a wall instead of through it, via the corridor
    {
      const scene = rooms()
      scene.tokens = [tok('corin', 'C1')]
      const r = planRoute(scene, scene.tokens[0], ['K1'])
      expect(r.rerouted).toBe(true)
      // It passes every corridor square, and never stands in the wall rows.
      for (const sq of ['F3', 'G3', 'H3']) expect(r.path).toContain(sq)
      expect(r.path.some((p) => /^[FGH][12456]$/.test(p))).toBe(false)
      expect(r.path[r.path.length - 1]).toBe('K1')
      expect(r.turns[0]).toBe('C1')
    }

    // keeps a straight line when nothing is in the way
    {
      const scene = rooms()
      scene.tokens = [tok('corin', 'A1')]
      const r = planRoute(scene, scene.tokens[0], ['E5'])
      expect(r.rerouted).toBe(false)
      expect(r.path).toEqual(['A1', 'B2', 'C3', 'D4', 'E5'])
    }

    // refuses a closed or locked door and names it
    for (const door of [{ open: false }, { open: false, locked: true }]) {
      const scene = rooms(door)
      scene.tokens = [tok('corin', 'C3')]
      expect(() => planRoute(scene, scene.tokens[0], ['K3'])).toThrow(MoveError)
      try {
        planRoute(scene, scene.tokens[0], ['K3'])
      } catch (err) {
        expect((err as Error).message).toMatch(door.locked ? /locked door at H3 \(e\)/ : /closed door at H3 \(e\)/)
      }
    }

    // walks through walls only with throughWalls
    {
      const scene = rooms({ open: false })
      scene.tokens = [tok('ghost', 'E3')]
      const r = planRoute(scene, scene.tokens[0], ['I2'], { throughWalls: true })
      expect(r.path[r.path.length - 1]).toBe('I2')
    }

    // will not slip diagonally past a wall corner
    {
      // Corridor mouth: from E2 (in the room) to F3 (corridor) diagonally would clip the corner at F3's top-left.
      const scene = rooms()
      scene.tokens = [tok('corin', 'E2')]
      const r = planRoute(scene, scene.tokens[0], ['F3'])
      expect(r.path).toEqual(['E2', 'E3', 'F3'])
    }

    // will not end on another creature, and says where it could go
    {
      const scene = rooms()
      scene.tokens = [tok('corin', 'A1'), tok('groth', 'C3')]
      expect(() => planRoute(scene, scene.tokens[0], ['C3'])).toThrow(/groth is there/)
    }
  })

  it('refuses a square inside a solid wall area (and 2 more)', () => {
    // refuses a square inside a solid wall area
    {
      const scene = rooms()
      scene.map.push({ type: 'rect', from: 'B2', to: 'C2', kind: 'wall' } as Shape)
      scene.tokens = [tok('corin', 'A1')]
      expect(() => planRoute(scene, scene.tokens[0], ['B2'])).toThrow(/inside a wall/)
      // ...and walks round it.
      const r = planRoute(scene, scene.tokens[0], ['D2'])
      expect(r.path).not.toContain('B2')
      expect(r.path).not.toContain('C2')
    }

    // lets a Large creature squeeze through a one-square corridor
    {
      const scene = rooms()
      scene.tokens = [tok('ogre', 'B2', 'large')]
      const r = planRoute(scene, scene.tokens[0], ['J2'])
      expect(r.squeezed).toBe(true)
    }

    // keeps pillars solid but lets void be flown over
    {
      const scene: MoveScene = {
        grid: { cols: 6, rows: 3 },
        map: [{ type: 'object', cell: 'C2', what: 'pillar' } as Shape, { type: 'rect', from: 'D1', to: 'D3', kind: 'void' } as Shape],
        tokens: [tok('corin', 'A2'), tok('bat', 'A1', 'small', { elevation: 10 })]
      }
      expect(() => planRoute(scene, scene.tokens[0], ['C2'])).toThrow(/can't stand there/)
      expect(() => planRoute(scene, scene.tokens[0], ['F2'])).toThrow(/can't get/)
      expect(planRoute(scene, scene.tokens[1], ['F1']).path).toContain('D1')
    }
  })
})

describe('marchWaits', () => {
  it('makes the one behind wait when both would take the same square at once; sends a group single file down a corridor', () => {
    // makes the one behind wait when both would take the same square at once
    {
      // Side by side, both heading into the one-square corridor: one has to go second.
      const waits = marchWaits([
        { path: ['E2', 'E3', 'F3', 'G3'], size: 'medium' },
        { path: ['E4', 'E3', 'F3', 'G3', 'H3'], size: 'medium' }
      ])
      expect(waits).toEqual([0, 1])
    }

    // sends a group single file down a corridor
    {
      const scene = rooms()
      scene.tokens = [tok('corin', 'E3'), tok('groth', 'E2'), tok('odette', 'E4')]
      const ids = new Set(scene.tokens.map((t) => t.id))
      const lead = planRoute(scene, scene.tokens[0], ['K3'], { ignore: ids })
      const second = planRoute(scene, scene.tokens[1], ['J3'], { ignore: ids, taken: [{ cell: 'K3', size: 'medium' }] })
      const third = planRoute(scene, scene.tokens[2], ['J4'], { ignore: ids, taken: [{ cell: 'K3', size: 'medium' }, { cell: 'J3', size: 'medium' }] })
      const waits = marchWaits([lead, second, third].map((r) => ({ path: r.path, size: 'medium' })))
      expect(waits[0]).toBe(0)
      // Nobody shares a square at any moment.
      const paths = [lead.path, second.path, third.path]
      const at = (i: number, t: number) => paths[i][Math.max(0, Math.min(paths[i].length - 1, t - waits[i]))]
      for (let t = 0; t < 40; t++) expect(new Set([0, 1, 2].map((i) => at(i, t))).size).toBe(3)
    }
  })
})

describe('movement squares', () => {
  it('reach round walls, through open doors only, never past a foe or onto a friend; count difficult ground double and, with 5-10-5, every second diagonal', () => {
    // reach round walls, through open doors only, never past a foe or onto a friend
    {
      const scene = rooms({ open: false })
      scene.tokens = [tok('corin', 'E3', 'medium', { owner: 'player' }), tok('groth', 'D3', 'medium', { companion: true })]
      const shut = reachWithin(scene, scene.tokens[0], 30)
      expect(shut.get('H3')).toBe(15)
      expect(shut.has('I3')).toBe(false)
      expect(shut.has('D3')).toBe(false)
      expect(shut.get('C3')).toBe(10)
      expect(shut.has('E3')).toBe(false)

      const open = rooms({ open: true })
      open.tokens = scene.tokens
      expect(reachWithin(open, open.tokens[0], 30).get('K3')).toBe(30)
      expect(reachWithin(open, open.tokens[0], 25).has('K3')).toBe(false)
      // A foe in the corridor shuts it.
      open.tokens = [scene.tokens[0], tok('bandit', 'G3')]
      expect(reachWithin(open, open.tokens[0], 60).has('H3')).toBe(false)
    }

    // count difficult ground double and, with 5-10-5, every second diagonal
    {
      const scene: MoveScene = { grid: { cols: 10, rows: 10 }, map: [{ type: 'rect', from: 'C1', to: 'C10', kind: 'difficult' } as Shape], tokens: [tok('corin', 'A1')] }
      const r = reachWithin(scene, scene.tokens[0], 30, { rule: '5-10-5' })
      expect(r.get('B2')).toBe(5)
      // One square, then the rough column.
      expect(r.get('C1')).toBe(15)
      expect(walkFeet(scene, scene.tokens[0], ['A1', 'D4'], '5-10-5')).toBe(25)
      expect(walkFeet(scene, scene.tokens[0], ['A1', 'D4'], '5')).toBe(20)
    }
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { blastReach, clearTo } from '../../src/shared/blast'
import { effectSquares, resolveEffect, type EffectParams, type Recipe } from '../../src/shared/effects'
import { formatCell } from '../../src/shared/grid'
import type { Shape } from '../../src/shared/scene'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playOne } from '../../src/main/mcpToolKit'
import { SYSTEMS, tempCampaign } from './helpers'

const GRID = { cols: 16, rows: 12, feet: 5 }
/** A wall down the middle of the room (between columns H and I), with whatever is cut into it. */
const wall = (...more: unknown[]): Shape[] => [{ type: 'line', points: ['I1', 'I12'], ...((more[0] as object) ?? {}) }, ...more.slice(1)] as Shape[]
const squares = (p: EffectParams & { recipe: Recipe }, from: [number, number], to: [number, number], map: Shape[]): string[] => {
  const e = resolveEffect(p, { x: from[0], y: from[1] }, { x: to[0], y: to[1] })
  const r = blastReach(e, { grid: GRID, map } as never)
  return effectSquares(e, GRID)
    .filter((c) => !r || r.reaches(c))
    .map(formatCell)
}
const fireball = { recipe: 'burst', radius: 20 } as const

describe('walls stop area effects', () => {
  it('a blast beside a wall leaves the far side alone (and 3 more)', () => {
    // a blast beside a wall leaves the far side alone
    {
      const got = squares(fireball, [6.5, 5.5], [6.5, 5.5], wall())
      expect(got).toContain('H6')
      expect(got.filter((c) => c[0] >= 'I')).toEqual([])
      expect(squares(fireball, [6.5, 5.5], [6.5, 5.5], [])).toContain('I6')
    }

    // it goes through an open door only where the line is straight, and over a hedge
    {
      const door = { type: 'door', cell: 'H6', side: 'e', open: true }
      const got = squares(fireball, [6.5, 5.5], [6.5, 5.5], wall({}, door))
      expect(got).toContain('J6')
      expect(got).not.toContain('I4')
      expect(squares(fireball, [6.5, 5.5], [6.5, 5.5], wall({}, { ...door, open: false }))).not.toContain('J6')
      expect(squares(fireball, [6.5, 5.5], [6.5, 5.5], wall({ style: 'hedge' }))).toContain('J6')
    }

    // cones, lines and blasts round the caster start at the caster
    {
      const past = (l: string[]): string[] => l.filter((c) => c[0] >= 'I')
      expect(past(squares({ recipe: 'cone', length: 60 }, [3.5, 5.5], [12.5, 5.5], wall()))).toEqual([])
      expect(past(squares({ recipe: 'beam', length: 60 }, [3.5, 5.5], [12.5, 5.5], wall()))).toEqual([])
      expect(past(squares({ recipe: 'nova', radius: 30 }, [5.5, 5.5], [5.5, 5.5], wall()))).toEqual([])
    }

    // a line is drawn only as far as the wall
    {
      const scene = { grid: GRID, map: wall() } as never
      expect(clearTo({ x: 3, y: 5.5 }, { x: 5, y: 5.5 }, 10, scene)).toBeCloseTo(0.5)
      expect(clearTo({ x: 3, y: 5.5 }, { x: 1, y: 5.5 }, 3, scene)).toBe(1)
    }
  })
})

describe('walls on the table', () => {
  let table: Table
  let cleanup: () => Promise<void>
  beforeEach(async () => {
    const t = await tempCampaign()
    cleanup = t.cleanup
    table = await Table.open(t.dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { gapMs: 0 } })
    // A wall between Hero (J10) and Mira (K10).
    await table.scenes.setMap((s) => ({ map: [...s.map, { type: 'line', points: ['K1', 'K14'] } as Shape] }))
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('tells the GM who the wall saved', async () => {
    const r = await playOne(table, { type: 'effect', preset: 'burst-fire', at: 'J10', radius: 10 } as never)
    expect(r).toMatch(/In the area: [^.]*Hero \(J10\)/)
    expect(r).not.toMatch(/In the area: [^.]*Mira/)
    expect(r).toMatch(/Behind a wall and not reached: [^.]*Mira \(K10\)/)
  })

  it('an aura does not reach through it either', async () => {
    const r = await playOne(table, { type: 'aura', preset: 'spirit-guardians', on: 'Mira' } as never)
    expect(r).not.toMatch(/Inside: .*Hero/)
  })
})

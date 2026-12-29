import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playerAddMark, playerClearMarks, playerRemoveMark, playerUpdateMark, placeMarkStep, removeMarkStep, sceneMarks } from '../../src/main/tableMarks'
import { MarkSchema, markGeometry, markIdFrom, markSquares, pointInMark, snapFeet, snapHalf, tokenInMark, describeMark, type Mark } from '../../src/shared/mapMarks'
import { SceneSchema } from '../../src/shared/scene'
import { formatCell } from '../../src/shared/grid'
import type { Presenter } from '../../src/main/stage'
import { SYSTEMS, tempCampaign } from './helpers'

// ------------------------------------------------------------------ geometry (pure)

const mark = (o: Partial<Mark>): Mark => MarkSchema.parse({ id: 'm', kind: 'circle', x: 0, y: 0, ...o })
const cells = (m: Mark) => markSquares(markGeometry(m), { cols: 30, rows: 30 }).map(formatCell)

describe('shape geometry', () => {
  it('a circle covers the squares whose centres are within its radius (and 4 more)', () => {
    // a circle covers the squares whose centres are within its radius
    {
      // A 20 ft radius sphere on the corner between four squares (the 2024 point of origin).
      const c = cells(mark({ kind: 'circle', x: 10, y: 10, size: 20 }))
      expect(c).toContain('J10')
      expect(c).toContain('G10') // 3.5 squares west of the corner
      expect(c).not.toContain('F10') // 4.5 squares
      expect(c.length).toBe(52)
    }

    // a cone is as wide as it is long and points where it faces
    {
      const east = mark({ kind: 'cone', x: 5, y: 5.5, size: 15, facing: 0 })
      const c = cells(east)
      // A square counts when its centre is inside: the cone widens to three squares at its far end.
      expect(c.sort()).toEqual(['F6', 'G6', 'H5', 'H6', 'H7'])
      expect(c).not.toContain('E6') // behind it
      expect(c).not.toContain('I6') // past its end
      const north = cells(mark({ kind: 'cone', x: 5.5, y: 5, size: 15, facing: 270 }))
      expect(north).toContain('F4')
      expect(north).not.toContain('F6')
    }

    // lines, squares, rectangles and custom outlines
    {
      const line = cells(mark({ kind: 'line', x: 0, y: 0.5, size: 30, width: 5, facing: 0 }))
      expect(line).toEqual(['A1', 'B1', 'C1', 'D1', 'E1', 'F1'])
      expect(cells(mark({ kind: 'square', x: 2, y: 2, size: 10 }))).toEqual(['B2', 'C2', 'B3', 'C3'])
      // A 20 × 10 rectangle turned a quarter becomes 10 wide and 20 tall.
      const rect = mark({ kind: 'rect', x: 5, y: 5, width: 20, height: 10, facing: 90 })
      const r = cells(rect)
      expect(r.length).toBe(8)
      expect(r).toEqual(expect.arrayContaining(['E4', 'F4', 'E7', 'F7']))
      expect(r).not.toContain('D5')
      const tri = mark({ kind: 'custom', x: 0, y: 0, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 4 }] })
      expect(cells(tri)).toEqual(expect.arrayContaining(['A1', 'B1', 'C1', 'A3']))
      expect(cells(tri)).not.toContain('D4')
      expect(pointInMark(markGeometry(tri), 2, 0)).toBe(true) // on an edge
    }

    // a token counts when any of its squares is inside
    {
      const g = markGeometry(mark({ kind: 'circle', x: 3, y: 3, size: 5 }))
      expect(tokenInMark(g, { cell: 'C3', size: 'medium' })).toBe(true)
      expect(tokenInMark(g, { cell: 'E5', size: 'medium' })).toBe(false)
      expect(tokenInMark(g, { cell: 'D5', size: 'large' })).toBe(false)
      expect(tokenInMark(g, { cell: 'C2', size: 'large' })).toBe(true)
    }

    // snapping, ids and words
    expect(snapHalf(3.26)).toBe(3.5)
    expect(snapFeet(17)).toBe(15)
    expect(snapFeet(1)).toBe(5)
    expect(markIdFrom('Fireball!', new Set(['fireball']))).toBe('fireball-2')
    expect(describeMark(mark({ kind: 'cone', name: 'Burning Hands', size: 15, facing: 90, x: 9.5, y: 10 }), { x: 9.5, y: 10 })).toBe(
      '"Burning Hands" 15 ft cone from J11 pointing south'
    )
    // Old scenes without shapes still load; a scene keeps its shapes.
    expect(SceneSchema.parse({ schemaVersion: 1, id: 's', name: 'S', grid: { cols: 5, rows: 5 }, tokens: [] }).marks).toBeUndefined()
    expect(() => MarkSchema.parse({ id: 'x', kind: 'custom', x: 0, y: 0, points: [{ x: 0, y: 0 }] })).toThrow()
  })
})

// ------------------------------------------------------------------ on the table

let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  let dir: string
  ;({ dir, cleanup } = await tempCampaign())
  const presenter: Presenter = { visible: () => true, show: (cue) => setTimeout(() => table?.stage.ack(cue.id), 2) }
  table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

const view = () => table.view().scene!.marks ?? []
const lastEvent = () => table.events.history(1)[0].text

describe('shapes on the table', () => {
  it('The player puts down a cone and the GM hears who is inside (hidden creatures stay hidden from the player)', async () => {
    // Tavern: the Hero on J10, bandits on H6 and L6, the hidden captain on Q5.
    const id = await playerAddMark(table, { kind: 'cone', name: 'Burning Hands', x: 10, y: 9, size: 60, facing: 270, color: '#ff6b4a' })
    expect(id).toBe('burning-hands')
    const v = view()[0]
    expect(v).toMatchObject({ id, kind: 'cone', by: 'player', at: { x: 10, y: 9 } })
    expect(v.inside).toEqual(['Bandit 2'])
    expect(lastEvent()).toMatch(/The player put a shape on the battlemap: "Burning Hands" 60 ft cone from the top-left corner of K10 pointing north\. Inside: Bandit 2\./)

    // A big circle over the captain: the player's view leaves him out, the GM's description flags him.
    await playerAddMark(table, { kind: 'circle', x: 16.5, y: 4.5, size: 10 })
    expect(view()[1].inside).not.toContain('Captain')
    expect(table.describe()).toMatch(/Shapes on the map[\s\S]*circle: 10 ft radius circle centred on Q5; put down by The player; inside: .*\(hidden\)/)
  })

  it('moves and turns are reported; a new name or colour is not', async () => {
    const id = await playerAddMark(table, { kind: 'line', x: 0, y: 0.5, size: 30 })
    const n = table.events.history(50).length
    await playerUpdateMark(table, id, { name: 'Trip wire', color: '#4fb4ff' })
    expect(table.events.history(50).length).toBe(n)
    expect(sceneMarks(table.scene)[0]).toMatchObject({ name: 'Trip wire', color: '#4fb4ff' })
    await playerUpdateMark(table, id, { x: 7, y: 5.5, facing: 0 })
    expect(lastEvent()).toMatch(/moved a shape: now "Trip wire" 30 × 5 ft line from H6 pointing east\. Inside: Bandit/)
    await expect(playerUpdateMark(table, 'nope', { x: 1 })).rejects.toThrow(/no longer/)
    await expect(playerUpdateMark(table, id, { x: 400 })).rejects.toThrow()
  })

  it('a shape pinned to a token moves with it', async () => {
    // A 10 ft circle around the Hero (centre of J10 is 9.5, 9.5).
    const id = await playerAddMark(table, { kind: 'circle', x: 9.5, y: 9.5, size: 10, token: 'hero' })
    expect(sceneMarks(table.scene)[0]).toMatchObject({ x: 0, y: 0, token: 'hero' })
    expect(view()[0].follows).toBe('Hero')
    await table.playerMove('hero', ['J8'])
    expect(view()[0].at).toEqual({ x: 9.5, y: 7.5 })
    // Unpinned, it stays where it is now.
    await playerUpdateMark(table, id, { token: null })
    expect(sceneMarks(table.scene)[0]).toMatchObject({ x: 9.5, y: 7.5 })
    expect(sceneMarks(table.scene)[0].token).toBeUndefined()
    // He can't pin one to a creature he can't see.
    await expect(playerUpdateMark(table, id, { token: 'captain' })).rejects.toThrow(/not on the map/)
  })

  it('remove and clear', async () => {
    const a = await playerAddMark(table, { kind: 'square', x: 3, y: 3, size: 10 })
    await playerAddMark(table, { kind: 'square', x: 6, y: 6, size: 10 })
    expect(sceneMarks(table.scene).map((m) => m.id)).toEqual(['square', 'square-2'])
    await playerRemoveMark(table, a)
    expect(lastEvent()).toMatch(/removed the shape square/)
    await playerClearMarks(table)
    expect(table.scene!.marks).toBeUndefined()
    expect(lastEvent()).toMatch(/cleared the shape/)
    await expect(playerAddMark(table, { kind: 'bogus' as never, x: 1, y: 1 })).rejects.toThrow(/Bad shape/)
  })

  it('the GM places, lists and removes shapes', async () => {
    const r = await table.stage.single(() => placeMarkStep(table, { kind: 'cone', at: 'Bandit', toward: 'Hero', size: 30, name: 'Breath' }))
    expect(r).toMatch(/Placed shape breath: "Breath" 30 ft cone from H6 pointing south-east\. Inside: .*Hero/)
    expect(view()[0]).toMatchObject({ by: 'gm', name: 'Breath' })
    expect(table.log.recent(1)[0].text).toBe('The GM marks "Breath" on the map.')
    const room = await table.stage.single(() => placeMarkStep(table, { kind: 'custom', at: 'C3', outline: ['C3', 'H3', 'H8', 'C8'] }))
    expect(room).toMatch(/Placed shape custom: custom shape with 4 corners centred on C3/)
    await playerAddMark(table, { kind: 'circle', x: 2, y: 2, size: 5 })
    expect(await table.stage.single(() => removeMarkStep(table, 'all', 'gm'))).toBe('Removed 2 shape(s).')
    expect(sceneMarks(table.scene).map((m) => m.by)).toEqual(['player'])
    await expect(table.stage.single(() => removeMarkStep(table, 'ghost'))).rejects.toThrow(/no shape "ghost"/)
    await expect(table.stage.single(() => placeMarkStep(table, { kind: 'custom', at: 'C3' }))).rejects.toThrow(/outline/)
  })
})

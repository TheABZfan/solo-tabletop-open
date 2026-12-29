import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { floorSeenAt, landing, onFloor, openSquare, parseFloorCell } from '../../src/shared/floors'
import { SceneSchema, type SceneInput } from '../../src/shared/scene'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playOne } from '../../src/main/mcpToolKit'
import { checkTarget } from '../../src/main/tableCover'
import { castSpell } from '../../src/main/tableSpells'
import { howFar, squareName } from '../../src/shared/squareName'
import { SYSTEMS, tempCampaign } from './helpers'

// A hall with a gallery round a big gap (E4 to L9), joined by stairs, over a cellar the player hasn't heard of.
const HALL: SceneInput = {
  schemaVersion: 1,
  id: 'hall',
  name: 'Hall',
  grid: { cols: 16, rows: 12 },
  map: [
    { type: 'rect', from: 'A1', to: 'P12', kind: 'floor', fill: 'stone' },
    { type: 'object', what: 'stairs-up', cell: 'N2', to: { floor: 1 } }
  ],
  floors: [
    {
      level: -1,
      name: 'Bone cellar',
      hidden: true,
      map: [{ type: 'rect', from: 'A1', to: 'P12', kind: 'floor', fill: 'dirt', note: 'the lich sleeps here' }]
    },
    {
      level: 1,
      name: 'Gallery',
      map: [
        { type: 'rect', from: 'A1', to: 'P12', kind: 'floor', fill: 'wood' },
        { type: 'rect', from: 'E4', to: 'L9', kind: 'void' },
        { type: 'door', cell: 'N8', side: 'e', open: false, note: 'trapped' },
        { type: 'object', what: 'stairs-down', cell: 'N2', to: { floor: 0 } }
      ]
    }
  ],
  tokens: [
    { id: 'corin', name: 'Corin', cell: 'D6', floor: 1, size: 'medium', owner: 'player' },
    { id: 'gob', name: 'Goblin', cell: 'J6', size: 'medium', owner: 'gm', hp: { current: 7, max: 7 } },
    { id: 'ogre', name: 'Ogre', cell: 'B6', size: 'medium', owner: 'gm' },
    { id: 'archer', name: 'Archer', cell: 'M6', floor: 1, size: 'medium', owner: 'gm' }
  ]
}

describe('one map with several floors', () => {
  const scene = SceneSchema.parse(HALL)

  it('each floor is a scene of its own, and gaps show what lies below (and 2 more)', () => {
    // each floor is a scene of its own, and gaps show what lies below
    expect(onFloor(scene, 1).tokens.map((t) => t.name)).toEqual(['Corin', 'Archer'])
    expect(onFloor(scene, 0).tokens.map((t) => t.name)).toEqual(['Goblin', 'Ogre'])
    expect(openSquare(scene, 1, { col: 5, row: 5 })).toBe(true)
    expect(openSquare(scene, 1, { col: 3, row: 5 })).toBe(false)
    expect(floorSeenAt(scene, 1, 5.5, 5.5)).toBe(0)
    expect(landing(scene, 1, { cell: 'F6', size: 'medium' })).toEqual({ level: 0, feet: 10 })
    // A large creature with one leg on the gallery doesn't fall.
    expect(landing(scene, 1, { cell: 'D6', size: 'large' }).level).toBe(1)

    // an upper floor is open air wherever nothing is drawn, a cellar is solid ground
    {
      const s = SceneSchema.parse({ ...HALL, tokens: [], floors: [{ level: -1, name: 'Cellar' }, { level: 1, name: 'Loft', map: [{ type: 'rect', from: 'A1', to: 'C3', kind: 'floor' }] }] })
      expect(openSquare(s, 1, { col: 1, row: 1 })).toBe(false)
      expect(openSquare(s, 1, { col: 8, row: 8 })).toBe(true)
      expect(openSquare(s, -1, { col: 8, row: 8 })).toBe(false)
    }

    // reads squares with a floor
    expect(parseFloorCell('c4@-1')).toEqual({ cell: 'C4', floor: -1 })
    expect(parseFloorCell('C4')).toEqual({ cell: 'C4' })
    expect(parseFloorCell('gob')).toBeNull()
  })
})

describe('a fight over several floors', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  const tok = (id: string) => table.scene!.tokens.find((t) => t.id === id)!
  const start = async (fog: boolean, extra: Partial<SceneInput> = {}): Promise<void> => {
    await table.createScene({ ...HALL, ...extra, ...(fog ? { fog: { enabled: true, light: 'bright', sight: 'party' } } : {}) })
    await table.explore()
  }

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('through the gap he sees the hall below, but not what stands under the gallery', async () => {
    await start(true)
    const view = table.view().scene!
    expect(view.tokens.map((t) => t.name).sort()).toEqual(['Archer', 'Corin', 'Goblin'])
    const seen = view.fog!.through!
    expect(seen[5][9]).toBe('1')
    expect(seen[5][1]).not.toBe('1')
  })

  it('looking up through the gap works too', async () => {
    await start(true, { tokens: [{ id: 'corin', name: 'Corin', cell: 'E6', size: 'medium', owner: 'player' }, { id: 'far', name: 'Archer', cell: 'M6', floor: 1, size: 'medium', owner: 'gm' }, { id: 'back', name: 'Sneak', cell: 'A6', floor: 1, size: 'medium', owner: 'gm' }] })
    expect(table.canSee(tok('far'))).toBe(true)
    expect(table.canSee(tok('back'))).toBe(false)
  })

  it('shots go through the gap, with the height counted, never through the boards', async () => {
    await start(false)
    expect(checkTarget(table, 'Corin', 'Goblin')).toMatchObject({ cover: expect.stringMatching(/none|half/), feet: 30 })
    expect(checkTarget(table, 'Corin', 'Archer')?.cover).toBe('none')
    expect(() => checkTarget(table, 'Corin', 'Ogre')).toThrow(/total cover.*floor between/)
  })

  it('a hidden floor and the notes on every floor never reach the window', async () => {
    await start(false)
    const sent = JSON.stringify(table.view())
    expect(sent).toContain('Gallery')
    expect(sent).not.toMatch(/Bone cellar|lich|trapped/)
    await playOne(table, { type: 'show_floor', floor: -1 })
    expect(table.view().scene!.floors!.map((f) => f.name)).toContain('Bone cellar')
    expect(JSON.stringify(table.view())).not.toContain('lich')
  })

  it('each floor remembers its own fog', async () => {
    await start(true)
    await table.paintFog({ rect: { from: 'A1', to: 'B2' } }, 'x', 0)
    const mark = (level: number): string => (level ? table.view().scene!.floors!.find((f) => f.level === level)! : table.view().scene!).fog!.cells[0][0]
    expect(mark(0)).toBe('x')
    await table.paintFog({ rect: { from: 'A1', to: 'B2' } }, 'D', 1)
    expect([mark(0), mark(1)]).toEqual(['x', 'D'])
    await table.close()
    table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS })
    expect([mark(0), mark(1)]).toEqual(['x', 'D'])
  })

  it('stairs take him to the matching square, also in a fight', async () => {
    await start(false)
    await table.playerMove('corin', ['N3'])
    await table.playerStairs('N2', 1)
    expect(tok('corin').floor ?? 0).toBe(0)
    expect(['M1', 'M2', 'M3', 'N1', 'N3', 'O1', 'O2', 'O3']).toContain(tok('corin').cell)
  })

  it('the GM moves creatures between floors; a fall lands below and says how far', async () => {
    await start(false)
    expect(await playOne(table, { type: 'change_floor', tokens: ['Goblin'], floor: 1 })).toContain('Goblin is now on Gallery')
    expect(tok('gob').floor).toBe(1)
    await expect(playOne(table, { type: 'change_floor', tokens: ['Archer'], how: 'fall' })).rejects.toThrow(/nowhere to fall/)
    await table.gmMove('Archer', 'L6')
    expect(await playOne(table, { type: 'change_floor', tokens: ['Archer'], how: 'fall' })).toContain('fell 10 ft')
    expect(tok('archer').floor ?? 0).toBe(0)
  })

  it('a square he points at is named on its own floor', async () => {
    await start(false)
    const view = table.view().scene!
    expect(squareName(view, 'N8@1')).toBe('the door')
    expect(squareName(view, 'N8@0')).toBeNull()
    expect(howFar(view, { cell: 'D6', floor: 1 }, 'J6@0')).toBe('on another floor (Ground floor)')
  })

  it('walking never changes floor', async () => {
    await start(false)
    await expect(table.gmMove('Goblin', 'A1@1')).rejects.toThrow(/change_floor/)
  })

  it('a door upstairs opens on its own floor', async () => {
    await start(false)
    await playOne(table, { type: 'door', cell: 'N8@1', side: 'e' })
    expect(table.scene!.floors!.find((f) => f.level === 1)!.map.find((s) => s.type === 'door')).toMatchObject({ open: true })
  })

  it('an aura only reaches its own floor', async () => {
    await start(false)
    const r = await playOne(table, { type: 'aura', name: 'Dread', on: 'Archer', shape: 'circle', size: 60 } as never)
    expect(r).toContain('Corin')
    expect(r).not.toContain('Goblin')
  })

  it('a blast stays on the floor it lands on', async () => {
    await start(false)
    const r = await playOne(table, { type: 'effect', preset: 'fireball', from: 'Corin', to: 'J6' } as never)
    expect(r).toMatch(/In the area: .*Goblin/)
    expect(r).not.toContain('Archer')
    expect(await playOne(table, { type: 'effect', preset: 'fireball', from: 'Corin', to: 'J6@1' } as never)).toMatch(/In the area: .*Archer/)
  })

  it('a blast and an aura are stopped by the walls of their own floor, not by those of another', async () => {
    const wall = { type: 'line' as const, points: ['K1', 'K13'] }
    const [hall, upstairs] = [HALL.map!, HALL.floors!]
    const blast = { type: 'effect', preset: 'fireball', at: 'I6' } as never
    const dread = { type: 'aura', name: 'Dread', on: 'Goblin', shape: 'circle', size: 60 } as never
    const tokens = [...HALL.tokens!, { id: 'rat', name: 'Rat', cell: 'M6', size: 'medium' as const, owner: 'gm' as const }]
    await start(false, { tokens, floors: upstairs.map((f) => (f.level === 1 ? { ...f, map: [...f.map!, wall] } : f)) })
    expect(await playOne(table, blast)).toMatch(/In the area: .*Rat/)
    expect(await playOne(table, dread)).toContain('Rat')
    await start(false, { id: 'hall-2', tokens, map: [...hall, wall] })
    expect(await playOne(table, blast)).toMatch(/not reached: Rat \(M6\)\.$/m)
    expect(await playOne(table, dread)).not.toContain('Rat')
  })

  it('a creature pushed over the edge falls', async () => {
    const [corin, , , archer] = HALL.tokens
    await start(false, { tokens: [{ ...corin, cell: 'C6' }, { ...archer, cell: 'D6' }] })
    expect(await castSpell(table, { spell: 'Thunderwave', caster: 'Corin', at: 'D6', targets: ['Archer'], saved: [false] } as never)).toMatch(/pushed 10 ft to F6.*fell 10 ft/s)
    expect(tok('archer')).toMatchObject({ cell: 'F6' })
    expect(tok('archer').floor ?? 0).toBe(0)
  })
})

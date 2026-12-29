import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { coverFrom, heightWalls, standingHeight } from '../../src/shared/cover'
import { reachWithin } from '../../src/shared/movement'
import { sightBlockers } from '../../src/shared/sight'
import type { Shape } from '../../src/shared/scene'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playOne } from '../../src/main/mcpToolKit'
import { SYSTEMS, tempCampaign } from './helpers'

// The knoll from the player's game (12-03): crossbowmen on the SE tower, a large white wolf behind the bolt-shed.
const PALISADE = { type: 'line', points: ['K8', 'AN8', 'AN38', 'K38', 'K8'], width: 0.4, style: 'palisade' }
const TOWER = { type: 'rect', from: 'AK35', to: 'AM37', kind: 'floor', fill: 'stone', elevation: 25 }
const SHED: Shape[] = [
  { type: 'rect', from: 'AA40', to: 'AC42', kind: 'floor', fill: 'wood' },
  { type: 'line', points: ['AA40', 'AD40', 'AD43', 'AA43', 'AA40'], style: 'timber' },
  { type: 'door', cell: 'AA41', side: 'w', open: false }
] as Shape[]
const GRID = { cols: 50, rows: 66, feet: 5 }
const walls = (map: Shape[]) => heightWalls({ grid: GRID, map })
const at = (cell: string, size = 'medium', z = 0) => ({ cell, size, z })
const SMALL = { cols: 12, rows: 12 }

describe('cover by the grid rule', () => {
  it('a large wolf right behind the shed has total cover from the tower (and 4 more)', () => {
    // a large wolf right behind the shed has total cover from the tower
    for (const shooter of ['AK36', 'AL36', 'AM36']) expect(coverFrom(walls(SHED), at(shooter), at('Y41', 'large'))).toBe('total')

    // with nothing in the way the shot is clear
    expect(coverFrom(walls([]), at('AK36'), at('Y41', 'large'))).toBe('none')

    // a wolf poking out past the corner can be shot, with cover
    {
      // Its top row sticks out above the shed's roofline.
      const c = coverFrom(walls(SHED), at('AK36'), at('Y38', 'large'))
      expect(['none', 'half']).toContain(c)
    }

    // a low wall stub gives half cover
    {
      const stub = [{ type: 'line', points: [[4, 4.5], [4, 5]] }] as unknown as Shape[]
      // The stub covers the lower half of the target square's west side.
      expect(coverFrom(heightWalls({ grid: SMALL, map: stub }), at('A5'), at('E5'))).toBe('half')
    }

    // an arrow slit leaves three-quarters cover, a solid wall total
    {
      const grid = SMALL
      const solid = [{ type: 'line', points: ['F1', 'F12'] }] as Shape[]
      expect(coverFrom(heightWalls({ grid, map: solid }), at('B6'), at('J6'))).toBe('total')
      // A narrow gap in the wall: only a sliver of the target can be reached.
      const slit = [
        { type: 'line', points: [[5, 0], [5, 5.47]] },
        { type: 'line', points: [[5, 5.53], [5, 12]] }
      ] as unknown as Shape[]
      const c = coverFrom(heightWalls({ grid, map: slit }), at('B6'), at('J6'))
      expect(c).toBe('three-quarters')
    }
  })
})

describe('doors and windows', () => {
  it('each kind lets through what it says: sight, light, shots and people; open or broken, everything', () => {
    // A wall between column E and F, and one opening in it.
    const scene = (o: object) => ({ grid: SMALL, tokens: [], map: [{ type: 'line', points: ['F1', 'F13'] }, { cell: 'E6', side: 'e', ...o }] as Shape[] })
    const passes = (o: object): string => {
      const s = scene(o)
      const cuts6 = (what: 'see' | 'light' | 'shoot' | 'walk'): boolean => sightBlockers(s, what).some((w) => w.a.x === 5 && w.b.x === 5 && w.a.y <= 5 && w.b.y >= 6)
      return (['see', 'light', 'shoot', 'walk'] as const).filter((w) => !cuts6(w)).join(' ')
    }
    const all = 'see light shoot walk'
    const kinds: [object, string, string][] = [
      ...['wood', 'double', 'iron', 'grand', 'gate', 'stone'].map((style): [object, string, string] => [{ type: 'door', style }, '', all]),
      ...['barred', 'portcullis'].map((style): [object, string, string] => [{ type: 'door', style }, 'see light shoot', all]),
      [{ type: 'door', style: 'curtain' }, 'walk', all],
      [{ type: 'window', style: 'shutters' }, '', all],
      [{ type: 'window', style: 'glass' }, 'see light', all],
      [{ type: 'window', style: 'leaded' }, 'see light', all],
      [{ type: 'window', style: 'stained' }, 'light', 'light'],
      [{ type: 'window', style: 'bars' }, 'see light shoot', 'see light shoot'],
      [{ type: 'window', style: 'slit' }, 'see light shoot', 'see light shoot']
    ]
    for (const [o, shut, open] of kinds) {
      expect(passes({ ...o, open: false }), JSON.stringify(o)).toBe(shut)
      expect(passes({ ...o, open: true }), `${JSON.stringify(o)} open`).toBe(open)
      expect(passes({ ...o, broken: true }), `${JSON.stringify(o)} broken`).toBe(all)
    }

    // Cover through one: from across the room, right at it, and for a wide door both squares.
    const cover = (o: object, from: string, to = 'H6') => coverFrom(heightWalls(scene(o)), at(from), at(to))
    expect(cover({ type: 'window', style: 'glass' }, 'E6')).toBe('total')
    expect(cover({ type: 'window', style: 'slit' }, 'C6')).toBe('three-quarters')
    expect(cover({ type: 'window', style: 'slit' }, 'E6')).toBe('none')
    expect(cover({ type: 'window', style: 'glass', open: true }, 'C6', 'F6')).toBe('half')
    expect(cover({ type: 'door', style: 'double', open: true }, 'E7', 'F7')).toBe('none')
    expect(cover({ type: 'door', style: 'wood', open: true }, 'E7', 'F7')).toBe('total')

    // An open window is climbed for a square more; a big creature doesn't fit; bars stop everyone.
    const walker = (size: string) => ({ id: 'w', name: 'W', cell: 'E6', size })
    const reach = (o: object, size = 'medium') => reachWithin(scene(o), walker(size), 30).get('F6')
    expect(reach({ type: 'window', open: true })).toBe(10)
    expect(reach({ type: 'door', open: true })).toBe(5)
    expect(reach({ type: 'window', style: 'bars' })).toBeUndefined()
    expect(reachWithin(scene({ type: 'window', open: true, span: 2 }), { ...walker('large'), cell: 'D6' }, 30).get('F6')).toBeUndefined()
    expect(reachWithin(scene({ type: 'door', style: 'double', open: true }), { ...walker('large'), cell: 'D6' }, 30).get('F6')).toBe(10)
  })
})

describe('heights', () => {
  const knoll = [PALISADE, TOWER, ...SHED] as Shape[]
  const scene = { grid: GRID, map: knoll }
  const up = (cell: string, size = 'medium') => ({ cell, size, z: standingHeight(scene, { cell, size }) })

  it('a tower top is raised ground, the yard is not (and 5 more)', () => {
    // a tower top is raised ground, the yard is not
    expect(up('AL36').z).toBe(25)
    expect(up('Y41', 'large').z).toBe(0)

    // on the ground the palisade hides what is outside; from the tower top it does not
    expect(coverFrom(walls(knoll), at('AL36'), at('AH45', 'large'))).toBe('total')
    expect(['none', 'half']).toContain(coverFrom(walls(knoll), up('AL36'), up('AH45', 'large')))

    // from the tower the wolf right behind the shed is still hidden
    for (const shooter of ['AK36', 'AL36', 'AM36']) expect(coverFrom(walls(knoll), up(shooter), up('Y41', 'large'))).toBe('total')

    // but a wolf further back, out of the shed's shadow, can be shot from the tower
    expect(coverFrom(walls(knoll), up('AL36'), up('S41', 'large'))).not.toBe('total')

    // a creature flying high enough sees over the palisade
    expect(coverFrom(walls(knoll), at('AH30', 'medium', 40), at('AH45', 'large'))).not.toBe('total')

    // a fence is low, a stone wall is not
    {
      const fence = [{ type: 'line', points: ['F1', 'F12'], style: 'hedge' }] as Shape[]
      const wall = [{ type: 'line', points: ['F1', 'F12'] }] as Shape[]
      // A hedge (6 ft) hides a medium creature standing right behind it from the ground…
      expect(coverFrom(heightWalls({ grid: SMALL, map: fence }), at('B6'), at('F6'))).not.toBe('none')
      // …but from a 20 ft balcony you see over it, and not over a 15 ft wall close behind which it stands.
      expect(coverFrom(heightWalls({ grid: SMALL, map: fence }), at('B6', 'medium', 20), at('H6'))).toBe('none')
      expect(coverFrom(heightWalls({ grid: SMALL, map: wall }), at('B6', 'medium', 20), at('F6'))).toBe('total')
    }
  })

  it('an open door lets sight through, a shut one does not', () => {
    const room = (open: boolean) =>
      [
        { type: 'line', points: ['F1', 'F12'] },
        { type: 'door', cell: 'F6', side: 'w', open }
      ] as Shape[]
    expect(coverFrom(heightWalls({ grid: SMALL, map: room(true) }), at('B6'), at('H6'))).not.toBe('total')
    expect(coverFrom(heightWalls({ grid: SMALL, map: room(false) }), at('B6'), at('H6'))).toBe('total')
  })
})

describe('the GM is held to line of sight', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS })
    await table.createScene({
      schemaVersion: 1,
      id: 'knoll',
      name: 'Knoll',
      grid: GRID,
      map: SHED,
      tokens: [
        { id: 'lothar', name: 'Lothar', cell: 'AK36', size: 'medium', owner: 'gm' },
        { id: 'wolf', name: 'White wolf', cell: 'Y41', size: 'large', owner: 'gm' },
        { id: 'ogre', name: 'Ogre', cell: 'AI38', size: 'large', owner: 'gm' },
        { id: 'corin', name: 'Corin', cell: 'AK44', size: 'medium', owner: 'player' }
      ]
    } as never)
  })

  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('refuses an attack roll or a bolt at a target behind total cover, and says why', async () => {
    // refuses an attack roll at a target behind total cover, and says why
    await expect(playOne(table, { type: 'roll', formula: '1d20+4', reason: 'Lothar shoots the wolf', attacker: 'Lothar', target: 'White wolf' })).rejects.toThrow(
      /Lothar can't target White wolf: total cover/
    )
    expect(table.view().rolls).toHaveLength(0)

    // refuses a bolt effect at the hidden wolf
    await expect(playOne(table, { type: 'effect', preset: 'arrow', from: 'Lothar', to: 'White wolf' } as never)).rejects.toThrow(/total cover/)
  })

  it('notes cover from creatures in the way, and lets a clear shot roll', async () => {
    const r = await playOne(table, { type: 'roll', formula: '1d20+4', reason: 'Lothar shoots Corin', attacker: 'Lothar', target: 'Corin' })
    expect(r).toMatch(/Rolled \(Lothar shoots Corin\)/)
    expect(r).toMatch(/\[Sight: /)
  })

  it('ignore_cover lets a special attack through, flagged', async () => {
    const r = await playOne(table, { type: 'roll', formula: '1d20+4', attacker: 'Lothar', target: 'White wolf', ignore_cover: true })
    expect(r).toContain('total cover (ignore_cover was given)')
  })

  it('a GM creature’s turn starts with what it can see and target', async () => {
    await table.initiativeStart([
      { token: 'Corin', init: 20 },
      { token: 'Lothar', init: 10 }
    ])
    const r = await playOne(table, { type: 'next_turn' })
    expect(r).toContain('Sight from Lothar at AK36:')
    expect(r).toMatch(/Total cover, can't be seen or targeted: White wolf/)
    expect(r).toMatch(/Can see and target: .*Corin/)
  })

  it('in a dark scene a target with no light on it is noted as unseen', async () => {
    await table.setFog({ enabled: true, light: 'dark' })
    const r = await playOne(table, { type: 'roll', formula: '1d20+4', attacker: 'Lothar', target: 'Corin' })
    expect(r).toMatch(/Lothar can't see Corin: it is in darkness/)
  })
})

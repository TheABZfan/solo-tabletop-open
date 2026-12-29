import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { standingHeight } from '../../src/shared/cover'
import { SceneSchema, TokenSchema, elevationLabel, elevationView, sceneView } from '../../src/shared/scene'
import { tempCampaign } from './helpers'

const tok = (more: Record<string, unknown>) => TokenSchema.parse({ id: 'x', name: 'X', owner: 'gm', cell: 'C3', ...more })
const ground = { map: [] as never[] }
const tower = SceneSchema.parse({
  schemaVersion: 1,
  id: 's',
  name: 'S',
  grid: { cols: 10, rows: 10 },
  map: [
    { type: 'rect', from: 'A1', to: 'C3', kind: 'floor', elevation: 20 },
    { type: 'rect', from: 'G7', to: 'H8', kind: 'floor', elevation: -10 }
  ],
  tokens: [
    { id: 'archer', name: 'Archer', owner: 'gm', cell: 'B2' },
    { id: 'wyvern', name: 'Wyvern', owner: 'gm', cell: 'E5', elevation: 30 },
    { id: 'pit', name: 'Trapped', owner: 'player', cell: 'G7' },
    { id: 'worm', name: 'Worm', owner: 'gm', cell: 'J10', elevation: -15 },
    { id: 'walker', name: 'Walker', owner: 'player', cell: 'E1' },
    { id: 'hid', name: 'Hidden flyer', owner: 'gm', cell: 'E2', elevation: 40, hidden: true }
  ]
})

describe('token elevation on the map', () => {
  it('tags flyers, burrowers, raised ground and pits; nothing at ground level (and 2 more)', () => {
    // tags flyers, burrowers, raised ground and pits; nothing at ground level
    {
      expect(elevationView(ground, tok({}))).toEqual({})
      expect(elevationView(ground, tok({ elevation: 30 }))).toEqual({ elevation: 30, aloft: true })
      expect(elevationView(ground, tok({ elevation: -10 }))).toEqual({ elevation: -10 })
      const v = Object.fromEntries(sceneView(tower).tokens.map((t) => [t.id, t]))
      expect(v.archer.elevation).toBe(20)
      expect(v.archer.aloft).toBeUndefined()
      expect(v.wyvern).toMatchObject({ elevation: 30, aloft: true })
      expect(v.pit.elevation).toBe(-10)
      expect(v.worm.elevation).toBe(-15)
      expect(v.walker.elevation).toBeUndefined()
      expect(v.hid).toBeUndefined()
    }

    // a creature in a pit stands below ground (sunken floor areas count, not just raised ones)
    expect(standingHeight(tower, { cell: 'G7', size: 'medium' })).toBe(-10)
    // A large creature half over the pit stands on the higher ground.
    expect(standingHeight(tower, { cell: 'F6', size: 'large' })).toBe(0)
    // Flying out of the pit.
    expect(standingHeight(tower, { cell: 'G7', size: 'medium', elevation: 15 })).toBe(5)

    // reads as plain words
    expect(elevationLabel(30)).toBe('30 ft up')
    expect(elevationLabel(-10)).toBe('10 ft down')
    expect(elevationLabel(0)).toBe('on the ground')
  })
})

describe('The player raising and lowering his own tokens', () => {
  let cleanup: () => Promise<void>
  let table: Table
  beforeEach(async () => {
    let dir: string
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(7) })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })
  const hero = () => table.scene!.tokens.find((t) => t.id === 'hero')!

  it('flies up and lands in 5 ft steps, and tells the GM', async () => {
    await table.playerElevation('hero', 5)
    await table.playerElevation('hero', 5)
    expect(hero().elevation).toBe(10)
    expect(table.view().scene!.tokens.find((t) => t.id === 'hero')).toMatchObject({ elevation: 10, aloft: true })
    await table.playerElevation('hero', 'land')
    expect(hero().elevation).toBeUndefined()
    const said = table.events.undelivered().map((e) => e.text)
    expect(said[0]).toMatch(/The player moved Hero up to 5 ft \(now 5 ft up\)/)
    expect(said[2]).toMatch(/Hero back to the ground/)
  })

  it('can go below ground, and only on his own tokens', async () => {
    await table.playerElevation('hero', -5)
    expect(hero().elevation).toBe(-5)
    await expect(table.playerElevation('bandit-1', 5)).rejects.toThrow(/own tokens/)
    await expect(table.playerElevation('Mira', 5)).rejects.toThrow(/own tokens/)
    await expect(table.playerElevation('hero', 500)).rejects.toThrow(/100 ft/)
  })
})

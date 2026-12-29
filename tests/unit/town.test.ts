import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeMap } from '../../src/main/places'
import { Table } from '../../src/main/table'
import { mapSvg } from '../../src/shared/mapArt'
import { LabelRoom, overlap, rect, roundMark, textBox, textWidth } from '../../src/shared/mapLabels'
import { mapView, RegionMapSchema } from '../../src/shared/places'
import { inside, toLine } from '../../src/shared/town/geo'
import { growTown } from '../../src/shared/town/grow'
import { readTown, TOWN_MILES, type Town } from '../../src/shared/town/words'
import { SYSTEMS, tempCampaign } from './helpers'

const grow = (words: string | Parameters<typeof readTown>[0], id = 'here') => {
  const t = readTown(words)
  return growTown(t, id, ...TOWN_MILES[t.size])
}
const size = (shape: [number, number][]): number => Math.abs(shape.reduce((s, p, i) => s + p[0] * shape[(i + 1) % shape.length][1] - shape[(i + 1) % shape.length][0] * p[1], 0) / 2)

describe('a town in a few words', () => {
  it('reads size, walls, water, country and buildings with their sides; what is spelled out wins, and a later change keeps the rest', () => {
    // reads size, walls, water, country and buildings with their sides
    {
      const t = readTown('walled river town, castle in the north-west, temple, market')
      expect(t).toMatchObject({ size: 'town', walls: true, river: true, country: 'fields' })
      expect(t.sites).toEqual([{ what: 'castle', side: 'nw' }, { what: 'temple' }, { what: 'market' }])
      const c = readTown('City on the west coast without walls, two temples, cathedral, harbour, in the snow')
      expect(c).toMatchObject({ size: 'city', walls: false, river: false, coast: 'w', country: 'snow' })
      expect(c.sites.map((s) => s.name ?? s.what)).toEqual(['market', 'temple', 'temple', 'Cathedral', 'Harbour'])
      expect(readTown('a village with no river')).toMatchObject({ size: 'village', river: false, sites: [{ what: 'green' }] })
    }

    // what is spelled out wins, and a later change keeps the rest
    {
      const t = readTown({ about: 'walled town by a river', walls: false, districts: ['Docks'], riverName: 'Alder' })
      expect(t).toMatchObject({ walls: false, river: true, districts: [{ name: 'Docks' }] })
      expect(readTown({ districts: ['Old Quarter'] }, t)).toMatchObject({ river: true, riverName: 'Alder', districts: [{ name: 'Old Quarter' }] })
    }
  })
})

describe('growing it', () => {
  it('the same words grow the same town; another seed grows another (and 2 more)', () => {
    // the same words grow the same town; another seed grows another
    {
      const t = readTown('walled town, temple')
      const a = JSON.stringify(growTown(t, 'x', 1, 0.67))
      for (let i = 0; i < 7; i++) growTown(t, `other-${i}`, 1, 0.67) // push it out of what is remembered
      expect(JSON.stringify(growTown(t, 'x', 1, 0.67))).toBe(a)
      expect(JSON.stringify(growTown({ ...t, seed: 5 }, 'x', 1, 0.67))).not.toBe(a)
    }

    // houses stand clear of the water, the streets and the great buildings; gates stand on dry land
    for (const [i, words] of ['walled river town, castle, temple, market', 'city on the east coast with a river, arena, academy, docks', 'village by a river, church, mill', 'walled desert city, palace, two temples'].entries())
      for (const id of ['one', 'three']) {
        const p = grow(words, id + i)
        expect(p.houses.length, words).toBeGreaterThan(p.town.size === 'village' ? 40 : 300)
        expect(p.gates.length, words).toBeGreaterThan(0)
        for (const h of p.houses) {
          expect(p.streets.some((s) => h.shape.some((q) => toLine(q[0], q[1], s.line) < s.width * 0.4)), `${words} ${id}: a house in the street`).toBe(false)
          expect(p.sites.some((s) => s.shape.length && h.shape.some((q) => inside(q[0], q[1], s.shape))), `${words} ${id}: a house in a great building`).toBe(false)
          expect(h.shape.some((q) => (p.sea && inside(q[0], q[1], p.sea)) || (p.river && toLine(q[0], q[1], p.river.line) < p.river.width / 2)), `${words} ${id}: a house in the water`).toBe(false)
        }
        for (const g of p.gates) expect(p.river && toLine(g.at[0], g.at[1], p.river.line) < p.river.width / 2).toBeFalsy()
        for (const s of p.town.sites) expect(p.sites.some((x) => x.what === s.what), `${words}: ${s.what}`).toBe(true)
        for (const s of p.sites) if (s.what !== 'docks') expect(size(s.shape)).toBeGreaterThan(p.k * p.k)
      }

    // puts a building on the side it was given
    {
      const p = grow('walled town, castle in the north-east, temple in the south')
      const market = p.sites.find((s) => s.what === 'market')!
      const [castle, temple] = [p.sites.find((s) => s.what === 'castle')!, p.sites.find((s) => s.what === 'temple')!]
      expect(castle.at[0] > market.at[0] && castle.at[1] < market.at[1]).toBe(true)
      expect(temple.at[1]).toBeGreaterThan(market.at[1])
    }
  }, 60_000)
})

/** Every name written on a map, as the box it fills. */
function names(svg: string): { text: string; box: [number, number][] }[] {
  const seen = new Map<string, { text: string; box: [number, number][] }>()
  for (const m of svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)) {
    const at = (k: string): string | undefined => new RegExp(`(?:^| )${k}="([^"]*)"`).exec(m[1])?.[1]
    if (at('x') === undefined || at('font-variant')) continue
    const px = Number(at('font-size'))
    const turn = /rotate\(([-\d.]+)/.exec(m[1])?.[1]
    const text = m[2].replace(/&#39;|&apos;/g, "'")
    const s = { x: Number(at('x')), y: Number(at('y')), anchor: at('text-anchor') as 'middle', turn: turn ? (Number(turn) * Math.PI) / 180 : 0 }
    // A hair smaller than the room kept for it: the numbers in the drawing are rounded.
    seen.set(`${m[2]} ${s.x} ${s.y}`, { text, box: textBox(s, textWidth(text, px, Number(at('letter-spacing') ?? 0)) * 0.98, px * 0.98) })
  }
  return [...seen.values()]
}
const clashes = (svg: string): string[] => {
  const all = names(svg)
  return all.flatMap((a, i) => all.slice(i + 1).filter((b) => overlap(a.box, b.box)).map((b) => `${a.text} / ${b.text}`))
}
const drawn = (id: string, t: Town, more: object = {}): string => {
  const [width, height] = TOWN_MILES[t.size]
  const p = growTown(t, id, width, height)
  const places = [...p.gates, ...p.sites].map((s) => ({ id: s.id, name: s.name, x: (s.at[0] * width) / 1000, y: (s.at[1] * width) / 1000, drawn: true }))
  return mapSvg(mapView(id, RegionMapSchema.parse({ schemaVersion: 1, name: 'Here', kind: 'city', width, height, features: [], places, town: t, ...more })))
}

describe('names on a map', () => {
  it('a name keeps its usual spot when free, else moves aside; it is never dropped (and 2 more)', () => {
    // a name keeps its usual spot when free, else moves aside; it is never dropped
    {
      const room = new LabelRoom(400, 300, 10)
      const spots = roundMark(200, 150, 14, 14, 10, 14)
      const a = room.take(spots, 80, 14)
      expect(a).toEqual(spots[0])
      const b = room.take(spots, 80, 14)
      expect(overlap(textBox(a, 80, 14), textBox(b, 80, 14))).toBe(false)
      room.block(rect(0, 0, 400, 300))
      expect(room.take(spots, 80, 14)).toBeTruthy()
    }

    // names on grown towns never lie over each other
    {
      const words = { about: 'walled river city, castle, cathedral, arena, academy, guildhall, barracks, graveyard, docks', districts: ['Old Quarter', 'Lantern Ward', 'Temple Hill', 'The Shambles', 'Southbank'], riverName: 'River Alder', streets: ['Kingsway', 'Mill Road'] }
      for (const id of ['a', 'b', 'c', 'd']) {
        const svg = drawn(id, readTown(words))
        expect(clashes(svg), id).toEqual([])
        for (const n of ['OLD QUARTER', 'Cathedral', 'Market Square', 'River Alder', 'Kingsway']) expect(svg).toContain(n)
      }
    }

    // names on a crowded region map never lie over each other
    {
      const places = ['Greyhaven', 'Old Ford', 'Millbrook', 'Saltmarsh Keep', 'Tarn End', 'Highwatch', 'Eastwold', 'Low Barrow'].map((name, i) => ({ id: `p${i}`, name, x: 50 + (i % 3) * 5, y: 30 + Math.floor(i / 3) * 5, mark: 'town' as const }))
      const svg = mapSvg(
        mapView('crowd', RegionMapSchema.parse({ schemaVersion: 1, name: 'The Westmarch', width: 100, height: 66, places, features: [{ kind: 'forest', name: 'Long Wood', points: [[40, 25], [70, 25], [70, 45], [40, 45]] }, { kind: 'river', name: 'River Lode', points: [[0, 40], [50, 36], [100, 30]] }] }))
      )
      expect(clashes(svg)).toEqual([])
      for (const p of places) expect(svg).toContain(p.name)
    }
  })
})

describe('write_map with a town', () => {
  let table: Table
  let cleanup: () => Promise<void>
  beforeEach(async () => {
    const c = await tempCampaign()
    cleanup = c.cleanup
    table = await Table.open(c.dir, { systemsDir: SYSTEMS, stage: { gapMs: 0 } })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('brings its gates and buildings as places, finds houses for the rest, and keeps what the GM added', async () => {
    const { map } = await writeMap(table, {
      name: 'Alderbridge',
      town: { about: 'walled river town, castle in the north, temple', districts: ['Tanners'] },
      places: [
        { id: 'red-lantern', name: 'The Red Lantern', mark: 'inn', near: 'market-square' },
        { id: 'hideout', name: 'The Quiet Cellar', near: 'Tanners', hidden: true },
        { id: 'castle', name: 'Castle Varn', note: 'Seat of the reeve' }
      ]
    })
    expect(map).toMatchObject({ kind: 'city', width: TOWN_MILES.town[0], height: TOWN_MILES.town[1] })
    const at = (id: string) => map.places.find((p) => p.id === id)!
    expect(at('castle')).toMatchObject({ name: 'Castle Varn', note: 'Seat of the reeve', drawn: true, mark: 'castle' })
    expect(map.places.filter((p) => p.mark === 'gate').length).toBeGreaterThan(1)
    const near = Math.hypot(at('red-lantern').x - at('market-square').x, at('red-lantern').y - at('market-square').y)
    expect(near).toBeGreaterThan(0)
    expect(near).toBeLessThan(0.12)
    expect(at('red-lantern')).not.toHaveProperty('near')
    // Grown again with a change: names, notes and the GM's own places stay.
    const again = (await writeMap(table, { id: 'alderbridge', town: { walls: false } })).map
    expect(again.places.find((p) => p.id === 'castle')).toMatchObject({ name: 'Castle Varn', note: 'Seat of the reeve' })
    expect(again.places.find((p) => p.id === 'hideout')).toMatchObject({ hidden: true })
    expect(again.places.some((p) => p.mark === 'gate' && /Gate$/.test(p.name))).toBe(false)
    // Taken off again, its painted places go with it.
    const plain = (await writeMap(table, { id: 'alderbridge', town: null })).map
    expect(plain.town).toBeUndefined()
    expect(plain.places.map((p) => p.id).sort()).toEqual(['hideout', 'red-lantern'])
  })

  it('says what near can be, and needs a town for it', async () => {
    await expect(writeMap(table, { name: 'A', town: 'village', places: [{ id: 'inn', name: 'Inn', near: 'the moon' }] })).rejects.toThrow(/Near can be: .*the-green/)
    await expect(writeMap(table, { name: 'B', width: 5, height: 5, places: [{ id: 'inn', name: 'Inn', near: 'north' }] })).rejects.toThrow(/needs x and y/)
  })

  it('what is hidden never reaches the window: not the place, nor its name in the recipe, nor the words', async () => {
    const { id, map } = await writeMap(table, {
      name: 'Quietwater',
      town: { about: 'town, temple of the drowned king', districts: ['Smugglers Row', 'Docks'], sites: [{ what: 'temple', name: 'Drowned Shrine' }] },
      places: [{ id: 'drowned-shrine', name: 'Drowned Shrine', hidden: true }, { id: 'smugglers-row', name: 'Smugglers Row', near: 'Docks', hidden: true }]
    })
    const sent = JSON.stringify(mapView(id, map)) + mapSvg(mapView(id, map))
    expect(sent).not.toMatch(/drowned|smugglers/i)
    expect(sent).toMatch(/Docks/)
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import {
  FEATURE_KINDS,
  MARKS,
  RegionMapSchema,
  SceneCardSchema,
  formatCoins,
  mapView,
  parsePrice,
  pay,
  routeMiles,
  travelDays,
  daysText,
  checkMap,
  type MapPlace
} from '../../src/shared/places'
import { mapSvg } from '../../src/shared/mapArt'
import { playerBuy, playerPin, playerRoute, revealMap, runTravelStep, writeCard, writeMap } from '../../src/main/places'
import { markPlace, placePage, playerPlaceNote } from '../../src/main/mapPlaces'
import { noteVisit } from '../../src/main/album'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { SYSTEMS, TEMPLATE, tempCampaign } from './helpers'

describe('coins', () => {
  it('reads and writes prices; pays like a sensible shopper', () => {
    // reads and writes prices
    expect(parsePrice('1 gp')).toBe(100)
    expect(parsePrice('2 gp 5 sp')).toBe(250)
    expect(parsePrice('4 cp')).toBe(4)
    expect(parsePrice('1 pp')).toBe(1000)
    expect(() => parsePrice('three shillings')).toThrow(/not a price/)
    expect(() => parsePrice('3 zz')).toThrow(/unknown coin/)
    expect(formatCoins(250)).toBe('2 gp 5 sp')
    expect(formatCoins(1)).toBe('1 cp')

    // pays like a sensible shopper
    expect(pay({ gp: 21 }, 100)).toMatchObject({ gp: 20 })
    // Breaking a gold piece for 5 sp gives 5 sp change.
    expect(pay({ gp: 2 }, 50)).toMatchObject({ gp: 1, sp: 5, cp: 0 })
    // Exact coins first.
    expect(pay({ gp: 2, sp: 5 }, 50)).toMatchObject({ gp: 2, sp: 0 })
    // Copper for a torch from silver: 9 cp change.
    expect(pay({ sp: 1 }, 1)).toMatchObject({ sp: 0, cp: 9 })
    // Electrum is used when it pays exactly; never handed out as change.
    expect(pay({ ep: 1, gp: 1 }, 50)).toMatchObject({ ep: 0, gp: 1 })
    expect(pay({ ep: 1, gp: 1 }, 30)).toMatchObject({ ep: 0, gp: 1, sp: 2 })
    expect(pay({ ep: 1 }, 50)).toMatchObject({ ep: 0 })
    expect(() => pay({ gp: 4, sp: 3 }, 500)).toThrow('Not enough coin: you have 4 gp 3 sp, and it costs 5 gp.')
    // Lots of small coins.
    expect(pay({ cp: 120 }, 100)).toMatchObject({ cp: 20 })
  })
})

describe('travel maths', () => {
  it('miles along a route and days at each pace', () => {
    expect(routeMiles([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 10 }])).toBe(11)
    expect(travelDays(41, 'normal')).toBe(2)
    expect(travelDays(10, 'normal')).toBe(0.5)
    expect(travelDays(30, 'fast')).toBe(1)
    expect(travelDays(19, 'slow')).toBe(1.5)
    expect(travelDays(0, 'slow')).toBe(0)
    expect(daysText(0.5)).toBe('half a day')
    expect(daysText(2)).toBe('2 days')
  })
})

describe('pictures', () => {
  it('every map feature and place mark draws, and text is escaped (and 2 more)', async () => {
    // every map feature and place mark draws, and text is escaped
    {
      const m = RegionMapSchema.parse({
        schemaVersion: 1,
        name: 'Test <Isles>',
        width: 40,
        height: 30,
        features: FEATURE_KINDS.map((kind, i) => ({
          kind,
          points: kind === 'label' ? [[5, 5]] : [[2 + i, 2], [10 + i, 4], [8 + i, 12], [3 + i, 10]],
          name: `${kind} "x"`,
          text: kind === 'label' ? 'Here be <eels>' : undefined
        })),
        places: MARKS.map((mark, i) => ({ id: `p${i}`, name: `${mark} & co`, x: 2 + i * 2, y: 20, mark })),
        party: { x: 5, y: 5 }
      })
      checkMap(m)
      const svg = mapSvg(mapView('test', m))
      expect(svg).not.toMatch(/NaN|undefined|Infinity/)
      expect(svg).toContain('Here be &lt;eels&gt;')
      expect(svg).toContain('&amp; co')
    }

    // a line needs two points and an area three
    {
      const bad = RegionMapSchema.parse({ schemaVersion: 1, name: 'x', width: 10, height: 10, features: [{ kind: 'forest', points: [[1, 1], [2, 2]] }] })
      expect(() => checkMap(bad)).toThrow(/needs at least 3 points/)
    }

    // the demo cards and map are valid; hidden things are left out of the window view
    {
      for (const id of ['lantern-row', 'hollins-outfitters', 'drowned-lantern']) {
        const r = SceneCardSchema.safeParse(JSON.parse(await readFile(path.join(TEMPLATE, 'cards', `${id}.json`), 'utf8')))
        expect(r.success, id).toBe(true)
      }
      const m = RegionMapSchema.parse(JSON.parse(await readFile(path.join(TEMPLATE, 'maps', 'millbrook.json'), 'utf8')))
      checkMap(m)
      const v = mapView('millbrook', m)
      expect(v.places.map((p) => p.id)).not.toContain('watchtower')
      expect(JSON.stringify(v)).not.toContain('gmNotes')
      expect(JSON.stringify(v)).not.toContain('Vessa')
      expect(v.features.some((f) => f.name === 'the old watch path')).toBe(false)
    }
  })
})

// ------------------------------------------------------------------ on the table

function fakeWindow() {
  const shown: StageCue[] = []
  let table: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => table?.stage.ack(cue.id), 2)
    }
  }
  return { shown, presenter, attach: (t: Table) => (table = t) }
}

describe('scene cards, maps and views on the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let win: ReturnType<typeof fakeWindow>

  const play = async (step: Step): Promise<string> => {
    const s = StepSchema.parse(step)
    await checkStepFull(table, s)
    return table.stage.single((id) => runStep(table, s, id))
  }
  const lines = (): string[] => table.view().log.map((l) => l.text)
  const events = async (): Promise<string[]> =>
    (await readFile(path.join(dir, 'logs', 'events.jsonl'), 'utf8').catch(() => ''))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l).text)
  const hero = () => table.sheets.find('hero')!

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    win = fakeWindow()
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 } })
    win.attach(table)
    table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('switching views writes campaign.json, brings in the sound, and fights bring the battlemap back', async () => {
    expect(table.view().places.view.kind).toBe('battlemap')
    const r = await play({ type: 'view', view: 'card', id: 'hollins-outfitters' })
    expect(r).toContain('scene card "Hollin\'s Outfitters"')
    const camp = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))
    expect(camp.view).toEqual({ kind: 'card', id: 'hollins-outfitters' })
    const v = table.view().places
    expect(v.card?.name).toBe("Hollin's Outfitters")
    expect(v.card?.npcs.map((n) => n.id)).toEqual(['hollin'])
    expect(v.card?.shop?.wares.map((w) => w.id)).not.toContain('hidden-map')
    expect(JSON.stringify(v)).not.toContain('watchtower')
    expect(table.view().audio.ambience?.ref).toBe('hearth')
    expect(lines()).toContain("The scene: Hollin's Outfitters.")
    expect(win.shown.some((c) => c.kind === 'view')).toBe(true)
    // A battlemap step brings the battlemap back; tokens and fog are as they were.
    await play({ type: 'move', token: 'Bandit', to: 'H8' })
    expect(table.view().places.view.kind).toBe('battlemap')
    await play({ type: 'view', view: 'region', id: 'millbrook' })
    expect(table.view().places.region?.name).toBe('Millbrook and the Westmarch')
    await table.initiativeStart([{ token: 'Hero', init: 12 }])
    expect(table.view().places.view.kind).toBe('battlemap')
    await expect(play({ type: 'view', view: 'card', id: 'nowhere' })).rejects.toThrow(/no scene card "nowhere"/)
  })

  it('The player buys arrows onto his ammo and rope into his inventory; Undo puts it all back', async () => {
    await expect(playerBuy(table, 'hollins-outfitters', 'arrows', 1)).rejects.toThrow(/not on the table/)
    await play({ type: 'view', view: 'card', id: 'hollins-outfitters' })
    const before = hero()
    const r = await playerBuy(table, 'hollins-outfitters', 'arrows', 1)
    expect(r.text).toBe('Bought Arrows for 1 gp. You have 20 gp left.')
    expect(hero().resources.find((x) => x.id === 'arrows')!.current).toBe(before.resources.find((x) => x.id === 'arrows')!.current + 20)
    await playerBuy(table, 'hollins-outfitters', 'rope', 2)
    expect(hero().inventory.find((i) => i.name === 'Rope (50 feet)')).toMatchObject({ qty: 2, weight: 5 })
    expect(table.cards.get('hollins-outfitters')!.shop!.wares.find((w) => w.id === 'rope')!.stock).toBe(2)
    await playerBuy(table, 'hollins-outfitters', 'rations', 3)
    expect(hero().values.gp).toBe(16)
    expect(hero().values.sp).toBe(5)
    const ev = await events()
    expect(ev.some((e) => e.startsWith('The player buys 2 × Rope (50 feet) for 2 gp at Hollin\'s wares'))).toBe(true)
    expect(lines()).toContain("Hero buys Arrows for 1 gp at Hollin's wares.")
    await expect(playerBuy(table, 'hollins-outfitters', 'potion', 1)).rejects.toThrow('Not enough coin: you have 16 gp 5 sp, and it costs 50 gp.')
    await expect(playerBuy(table, 'hollins-outfitters', 'rope', 3)).rejects.toThrow('Only 2 left.')
    await expect(playerBuy(table, 'hollins-outfitters', 'hidden-map', 1)).rejects.toThrow(/isn't for sale/)
    await table.undoSheet() // rations
    await table.undoSheet() // rope
    expect(hero().inventory.find((i) => i.name === 'Rope (50 feet)')).toBeUndefined()
    expect(table.cards.get('hollins-outfitters')!.shop!.wares.find((w) => w.id === 'rope')!.stock).toBe(4)
    expect(hero().values.gp).toBe(20)
  })

  it('travel walks the party marker, writes the log and moves the days on', async () => {
    const r = await play({ type: 'travel', to: 'greyhaven', via: ['old-ford'], pace: 'normal', weather: 'light rain' })
    expect(r).toMatch(/Day 1: Millbrook → Greyhaven, [\d.]+ miles at a normal pace \(1 day\)\. Weather: light rain\./)
    const m = table.maps.get('millbrook')!
    expect(m.party).toEqual({ x: 10.5, y: 20.5 })
    expect(m.log[0]).toMatchObject({ day: 1, from: 'Millbrook', to: 'Greyhaven', pace: 'normal', weather: 'light rain' })
    expect(table.view().places.calendar.day).toBe(2)
    expect(table.view().places.view).toMatchObject({ kind: 'region', id: 'millbrook' })
    const cue = win.shown.find((c) => c.kind === 'travel')!
    expect(cue.kind === 'travel' && cue.path).toEqual([[31, 19], [22, 22.5], [10.5, 20.5]])
    expect(lines().some((l) => l.startsWith('Day 1: Millbrook → Greyhaven'))).toBe(true)
    await play({ type: 'travel', note: 'Storm: the party waits it out', weather: 'storm' })
    expect(table.maps.get('millbrook')!.log[1]).toMatchObject({ day: 2, from: 'Greyhaven', to: 'Greyhaven', miles: 0 })
    expect(table.view().places.calendar.day).toBe(3)
    await expect(play({ type: 'travel', to: 'atlantis' })).rejects.toThrow(/no place "atlantis"/)
  })

  it('a card shows the hour and weather of the day', async () => {
    const { writeCard } = await import('../../src/main/places')
    const clock = (c: Record<string, unknown>) => table.campaign.update((x) => ({ next: { ...x, ...c }, result: null }))
    await clock({ day: 3, time: 'day', weather: undefined })
    await writeCard(table, { name: 'The Green', art: { layout: 'fields', time: 'dusk', weather: 'rain' }, npcs: ['hollin'] })
    const shown = await play({ type: 'view', view: 'card', id: 'the-green' })
    expect(shown).toContain('The picture shows dusk, rain. The clock says day: set it with pass_time')
    // Its rain is now the day's weather, and the card on disk stays as written while the clock moves on.
    expect(table.campaign.current!.weather).toEqual({ day: 3, is: 'light rain' })
    await clock({ time: 'night', weather: { day: 3, is: 'snow' } })
    expect(table.view().places.card!.art).toMatchObject({ time: 'night', weather: 'snow' })
    expect(table.cards.get('the-green')!.art).toMatchObject({ time: 'dusk', weather: 'rain' })
  })

  it('hidden places appear only when revealed; maps unlock for the Maps tab; pins and routes reach the GM', async () => {
    expect(table.view().places.maps.map((m) => m.id)).toEqual(['millbrook'])
    expect(JSON.stringify(table.view())).not.toContain('Broken Watchtower')
    await table.maps.update('millbrook', (m) => ({ ...m, revealed: false }))
    expect(table.view().places.maps).toEqual([])
    const unlocked: string[][] = []
    table.on('maps-unlocked', (ids: string[]) => unlocked.push(ids))
    expect(await revealMap(table, 'millbrook', { show: ['watchtower', 'the old watch path'], revealed: true })).toContain('Revealed: Broken Watchtower')
    expect(unlocked).toEqual([['millbrook']])
    const v = table.view().places.maps[0]
    expect(v.places.map((p) => p.id)).toContain('watchtower')
    expect(v.features.some((f) => f.name === 'the old watch path')).toBe(true)
    await expect(revealMap(table, 'millbrook', { show: ['narnia'] })).rejects.toThrow(/not a place/)

    await playerPin(table, 'millbrook', { action: 'add', x: 31.5, y: 19.2, text: 'Ask Hollin about the tower' })
    expect(table.maps.get('millbrook')!.pins).toEqual([{ x: 31.5, y: 19.2, text: 'Ask Hollin about the tower', by: 'player' }])
    await expect(playerPin(table, 'millbrook', { action: 'delete', index: 0, was: 'something else' })).rejects.toThrow(/changed/)
    await playerPin(table, 'millbrook', { action: 'delete', index: 0, was: 'Ask Hollin about the tower' })
    const route = await playerRoute(table, 'millbrook', [{ x: 31, y: 19 }, { x: 22, y: 22.5 }, { x: 10.5, y: 20.5 }])
    expect(route).toMatch(/The player plans a route on Millbrook and the Westmarch: Millbrook → Old Ford → Greyhaven, 21.3 miles \(about 1 day at a normal pace/)
    const ev = await events()
    expect(ev).toContain('The player pinned a note on Millbrook and the Westmarch at Millbrook: "Ask Hollin about the tower"')
    expect(ev.some((e) => e.startsWith('The player removed the pin'))).toBe(true)
  })

  it('the GM writes cards and maps; fields given replace, the rest are kept; bad recipes are refused', async () => {
    await expect(writeCard(table, { id: 'smithy' })).rejects.toThrow(/give a name/)
    const r = await writeCard(table, { name: 'The Smithy', art: { layout: 'shop-inside' }, shop: { wares: [{ name: 'Dagger', price: '2 gp' }] } })
    expect(r.id).toBe('the-smithy')
    await writeCard(table, { id: 'the-smithy', mood: 'Hot and loud.' })
    expect(table.cards.get('the-smithy')!.shop!.wares).toHaveLength(1)
    await expect(writeCard(table, { id: 'the-smithy', shop: { wares: [{ name: 'Axe', price: 'ten bob' }] } })).rejects.toThrow(/not a price/)
    await expect(writeCard(table, { id: 'the-smithy', ambience: 'kazoo-band' })).rejects.toThrow(/no sound/)
    await writeCard(table, { id: 'the-smithy', shop: null })
    expect(table.cards.get('the-smithy')!.shop).toBeUndefined()
    await expect(writeMap(table, { name: 'Bad', width: 10, height: 10, features: [{ kind: 'river', points: [[1, 1]] }] })).rejects.toThrow(/needs at least 2 points/)
    const m = await writeMap(table, { name: 'Little Isle', width: 10, height: 8, places: [{ id: 'harbour', name: 'Harbour', x: 2, y: 3, mark: 'port' }] })
    expect(m.map.revealed).toBeUndefined()
    expect(table.describe()).toContain('little-isle (Little Isle, region, 10×8 miles, not unlocked)')
  })
})

describe('places on a map', () => {
  let cleanup: () => Promise<void>
  let table: Table
  beforeEach(async () => {
    let dir: string
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { gapMs: 0 } })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })
  const at = (id: string): MapPlace | undefined => table.maps.get('millbrook')!.places.find((p) => p.id === id)

  it('mark_place adds, changes, moves and removes one place and leaves the others alone', async () => {
    const before = structuredClone(table.maps.get('millbrook')!.places)
    const r = await markPlace(table, { map: 'millbrook', name: 'The Leaning Stone', near: 'old-ford', direction: 'north-east', miles: 5, about: 'A tall stone.' })
    expect(r.text).toMatch(/Marked The Leaning Stone \(id the-leaning-stone\).*Nearest: Old Ford 5 miles/)
    expect(at('the-leaning-stone')!.x - at('old-ford')!.x).toBeCloseTo(3.54, 1)
    expect(at('the-leaning-stone')!.y - at('old-ford')!.y).toBeCloseTo(-3.54, 1)
    // By name; what isn't given stays, null clears.
    await markPlace(table, { map: 'millbrook', name: 'the leaning stone', note: 'It hums.', mark: 'shrine' })
    expect(at('the-leaning-stone')).toMatchObject({ about: 'A tall stone.', note: 'It hums.', mark: 'shrine' })
    await markPlace(table, { map: 'millbrook', id: 'the-leaning-stone', about: null, x: 20, y: 10 })
    expect(at('the-leaning-stone')).toMatchObject({ x: 20, y: 10, note: 'It hums.' })
    expect(at('the-leaning-stone')!.about).toBeUndefined()
    await markPlace(table, { map: 'millbrook', id: 'the-leaning-stone', remove: true })
    expect(table.maps.get('millbrook')!.places).toEqual(before)
    // Refused, with nothing written.
    for (const [a, why] of [
      [{ name: 'Nowhere' }, /both x and y/],
      [{ name: 'Nowhere', x: 9999, y: 1 }, /off the map/],
      [{ name: 'Nowhere', near: 'old-ford' }, /direction/],
      [{ name: 'Nowhere', near: 'narnia', direction: 'east', miles: 1 }, /no place "narnia"/],
      [{ name: 'Nowhere', x: 1, y: 1, card: 'no-such-card' }, /no scene card/],
      [{ id: 'nowhere', note: 'x' }, /Give a name/]
    ] as const)
      await expect(markPlace(table, { map: 'millbrook', ...a })).rejects.toThrow(why)
    expect(table.maps.get('millbrook')!.places).toEqual(before)
  })

  it('on a grown town: near alone finds a house, and what is painted there stays put', async () => {
    await writeMap(table, { name: 'Old Town', town: 'walled river town, castle, temple, market' })
    const places = (): MapPlace[] => table.maps.get('old-town')!.places
    const n = places().length
    await markPlace(table, { map: 'old-town', name: 'The Red Lantern', mark: 'inn', near: 'market-square' })
    await markPlace(table, { map: 'old-town', id: 'castle', about: 'Home of the duke.' })
    await markPlace(table, { map: 'old-town', name: 'The Blue Door', near: 'north' })
    expect(places()).toHaveLength(n + 2)
    expect(places().find((p) => p.id === 'castle')!.about).toBe('Home of the duke.')
    await markPlace(table, { map: 'old-town', id: 'castle', about: null })
    expect(places().find((p) => p.id === 'castle')!.about).toBeUndefined()
    await expect(markPlace(table, { map: 'old-town', id: 'castle', remove: true })).rejects.toThrow(/drawn on the map/)
    await markPlace(table, { map: 'old-town', id: 'the-red-lantern', remove: true })
    expect(places()).toHaveLength(n + 1)
  })

  it('The player sees the picture and the people only once he has been there, and his notes stay', async () => {
    await writeCard(table, { name: 'The Leaning Inn', npcs: ['tobin'], art: { layout: 'tavern-inside' } })
    await revealMap(table, 'millbrook', { revealed: true })
    await markPlace(table, { map: 'millbrook', name: 'The Leaning Inn', x: 20, y: 10, card: 'the-leaning-inn' })
    const seen = (): boolean => !!table.view().places.maps[0].places.find((p) => p.id === 'the-leaning-inn')!.visited
    expect(seen()).toBe(false)
    expect(placePage(table, 'millbrook', 'the-leaning-inn')).toEqual({ here: false, visited: false, people: [] })
    // Hidden places have no page at all.
    expect(placePage(table, 'millbrook', 'watchtower')).toBeNull()

    await noteVisit(table, 'the-leaning-inn')
    expect(seen()).toBe(true)
    await writeCard(table, { id: 'the-leaning-inn', art: { layout: 'cellar' } })
    expect(placePage(table, 'millbrook', 'the-leaning-inn')).toMatchObject({ visited: true, last: 1, scene: { art: { layout: 'tavern-inside' } } })
    // The road counts as well: the party has left Millbrook, and stands at the ford.
    await runTravelStep(table, { type: 'travel', map: 'millbrook', to: 'old-ford' })
    expect(placePage(table, 'millbrook', 'old-ford')).toMatchObject({ here: true, visited: true, last: 2 })
    expect(placePage(table, 'millbrook', 'millbrook')).toMatchObject({ here: false, visited: true, last: 1 })

    await playerPlaceNote(table, 'millbrook', 'the-leaning-inn', { action: 'add', text: ' Ask about the cellar ' })
    await expect(playerPlaceNote(table, 'millbrook', 'watchtower', { action: 'add', text: 'x' })).rejects.toThrow(/not on your map/)
    // The GM writes the whole list again, without one place: the notes stay and the lost one is named.
    const all = table.maps.get('millbrook')!.places.map(({ notes: _n, ...p }) => p)
    expect((await writeMap(table, { id: 'millbrook', places: all.filter((p) => p.id !== 'greyhaven') })).dropped).toEqual(['Greyhaven'])
    expect(at('the-leaning-inn')!.notes).toEqual([{ text: 'Ask about the cellar', day: 2 }])
    await expect(playerPlaceNote(table, 'millbrook', 'the-leaning-inn', { action: 'delete', index: 0, was: 'other' })).rejects.toThrow(/changed/)
    await playerPlaceNote(table, 'millbrook', 'the-leaning-inn', { action: 'delete', index: 0, was: 'Ask about the cellar' })
    expect(at('the-leaning-inn')!.notes).toEqual([])
  })
})

describe('the place tools through a real client', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { gapMs: 0 } })
    mcp = await startMcpServer({ table: () => table, renderSvg: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
    await table.close()
    await cleanup()
  })
  const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean; images: number }> => {
    const r = await client.callTool({ name, arguments: args })
    const c = r.content as { type: string; text?: string }[]
    return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError, images: c.filter((x) => x.type === 'image').length }
  }

  it('write_scene_card and write_map return previews; show_view, travel and reveal_map work', async () => {
    const c = await call('write_scene_card', { name: 'Fish Market', art: { layout: 'market', time: 'dawn' }, things: ['Gulls everywhere'], ambience: 'harbour' })
    expect(c.isError).toBe(false)
    expect(c.images).toBe(1)
    expect(c.text).toContain('Made scene card "Fish Market" (id fish-market)')
    const m = await call('write_map', { name: 'Old Town', kind: 'city', width: 1.2, height: 0.8, features: [{ kind: 'street', points: [[0.1, 0.4], [1.1, 0.4]] }], places: [{ id: 'gate', name: 'West Gate', x: 0.1, y: 0.4, mark: 'gate' }] })
    expect(m.images).toBe(1)
    expect((await call('show_view', { view: 'card', id: 'fish-market' })).text).toContain('Now showing the scene card "Fish Market"')
    expect((await call('travel', { map: 'millbrook', to: 'old-ford' })).text).toContain('Millbrook → Old Ford')
    expect((await call('reveal_map', { map: 'old-town' })).text).toContain('Old Town is unlocked in the Maps tab.')
    const state = await call('get_table_state', {})
    expect(state.text).toContain('Showing: region map "Millbrook and the Westmarch" (millbrook). Day 2.')
    const seq = await call('play_sequence', { steps: [{ type: 'view', view: 'card', id: 'nope' }] })
    expect(seq.isError).toBe(true)
  })
})

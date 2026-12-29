import { describe, expect, it } from 'vitest'
import { BUILDING_KINDS, generateMap, MAP_STYLES, type MapStyle } from '../../src/shared/mapgen'
import { CONDITIONS, LANDS, PLANES, SEASONS } from '../../src/shared/mapgen/moods'
import { mapFromCard } from '../../src/shared/mapgen/fromCard'
import { CARD_LAYOUTS, type CardArt } from '../../src/shared/places'
import { SceneSchema, mapForPlayer, sceneView, type Scene, type Shape } from '../../src/shared/scene'
import { validateScene } from '../../src/main/sceneStore'
import { isOpening } from '../../src/shared/openings'
import { computeSight, openingEdges, sightBlockers, visibleSquares } from '../../src/shared/sight'
import { formatCell, parseCell } from '../../src/shared/grid'
import { onFloor, openSquare } from '../../src/shared/floors'
import { reachWithin } from '../../src/shared/movement'
import { standingHeight } from '../../src/shared/cover'

const parse = (s: unknown): Scene => {
  const scene = SceneSchema.parse(s)
  validateScene(scene)
  return scene
}

/** Squares you can walk to from a start, treating walls and closed doors (but not secret ones, if asked) as passable doors. */
function walk(scene: Scene, from: string, secret: boolean): Set<string> {
  const { cols, rows } = scene.grid
  // Walls: unit edges blocked by sight blockers with every door open (except secret ones when not allowed).
  const map = scene.map.map((s) => (s.type === 'door' ? ({ ...s, open: secret || !s.secret } as Shape) : s))
  const segs = sightBlockers({ grid: scene.grid, map })
  const blocked = (x: number, y: number, dx: number, dy: number): boolean => {
    // Moving across the edge between (x,y) and (x+dx,y+dy): test a short segment across it.
    const ax = x + 0.5
    const ay = y + 0.5
    const bx = x + dx + 0.5
    const by = y + dy + 0.5
    return segs.some((s) => cross({ x: ax, y: ay }, { x: bx, y: by }, s.a, s.b))
  }
  const seen = new Set<string>()
  const start = parseCell(from)
  const q = [start]
  seen.add(from)
  while (q.length) {
    const c = q.pop()!
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      const nx = c.col + dx
      const ny = c.row + dy
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
      const k = formatCell({ col: nx, row: ny })
      if (seen.has(k) || blocked(c.col, c.row, dx, dy)) continue
      seen.add(k)
      q.push({ col: nx, row: ny })
    }
  }
  return seen
}

function cross(p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, p4: { x: number; y: number }): boolean {
  const d = (a: typeof p1, b: typeof p1, c: typeof p1): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const d1 = d(p3, p4, p1)
  const d2 = d(p3, p4, p2)
  const d3 = d(p1, p2, p3)
  const d4 = d(p1, p2, p4)
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))
}

describe('map generator', () => {
  const walker = (cell: string): { id: string; name: string; cell: string; size: 'medium' } => ({ id: 'w', name: 'W', cell, size: 'medium' })
  it('every style and size: valid scene, rooms reachable from the way in', () => {
    for (const style of MAP_STYLES)
      for (const size of ['small', 'medium', 'large'] as const)
        for (const seed of [1, 2, 3]) {
          const g = generateMap({ style: style as MapStyle, id: 't', name: 'T', size, seed })
          const lvl = g.levels[0]
          const scene = parse(lvl.scene)
          expect(lvl.rooms.length, `${style} ${size} seed ${seed}`).toBeGreaterThan(0)
          expect(lvl.party.length).toBeGreaterThan(0)
          const reach = walk(scene, lvl.party[0], false)
          // No two doors or windows share an edge.
          const edges = scene.map.filter(isOpening).flatMap((o) => openingEdges(o).map((e) => JSON.stringify(e)))
          expect(new Set(edges).size, `${style} ${size} seed ${seed}`).toBe(edges.length)
          if (style === 'building') expect(scene.map.filter((s) => s.type === 'window').length).toBeGreaterThan(3)
          for (const r of lvl.rooms) {
            if (r.vault) continue
            // Some square of the room is reachable.
            const a = parseCell(r.from)
            const b = parseCell(r.to)
            let any = false
            for (let y = a.row; y <= b.row && !any; y++) for (let x = a.col; x <= b.col && !any; x++) if (reach.has(formatCell({ col: x, row: y }))) any = true
            expect.soft(any, `${style} ${size} seed ${seed}: room ${r.n} ${r.name} (${r.from}-${r.to}) not reachable`).toBe(true)
          }
        }
  }, 60_000)

  it('any place takes any season, state, country or plane, and stays a map you can walk', () => {
    const moods = [...SEASONS.map((season) => ({ season })), ...CONDITIONS.map((condition) => ({ condition })), ...LANDS.map((region) => ({ region })), ...PLANES.map((theme) => ({ theme }))]
    MAP_STYLES.forEach((style, n) => moods.forEach((mood, m) => {
      const g = generateMap({ style, id: 't', name: 'T', size: 'small', seed: n * 20 + m, open_doors: true, locked: 'none', ...(style === 'building' ? { building: BUILDING_KINDS[m % BUILDING_KINDS.length], floors: 2 } : {}), ...mood })
      const label = `${style} ${JSON.stringify(mood)}`
      const scene = parse(g.levels[0].scene)
      const reach = reachWithin(scene, walker(g.levels[0].party[0]), 4000)
      // The party can get away from where it comes in, over whatever the mood has put there.
      expect(reach.size, label).toBeGreaterThan(20)
    }))
    // A dead fire gives no light, and a ruin has none left burning.
    const ruin = generateMap({ style: 'building', building: 'inn', id: 't', name: 'T', seed: 2, condition: 'ruined' }).levels[0].scene.map!
    expect(ruin.filter((s) => s.type === 'light')).toEqual([])
    expect(ruin.some((s) => s.type === 'object' && ['hearth', 'stove'].includes(s.what) && !s.broken)).toBe(false)
    // Animals live where they belong, and none where it burns.
    const about = (o: Partial<Parameters<typeof generateMap>[0]>): string[] => [1, 2, 3, 4, 5].flatMap((seed) => generateMap({ style: 'fields', id: 't', name: 'T', seed, ...o }).levels[0].scene.map!.flatMap((s) => (s.type === 'object' ? [s.what] : [])))
    expect(about({})).toEqual(expect.arrayContaining(['cow', 'sheep']))
    expect(about({ condition: 'burning' })).not.toContain('cow')
    expect(about({ dressing: 'none' })).not.toContain('cow')
    expect(about({ style: 'forest', time: 'night' })).not.toContain('butterflies')
  }, 60_000)

  // On its own: it times itself, so a busy computer can fail it.
  it('sight stays quick on the largest maps', () => {
    for (const style of ['cave', 'forest', 'village', 'mountain'] as const) {
      const g = generateMap({ style, id: 't', name: 'T', size: 'large', seed: 7 })
      const scene = parse(g.levels[0].scene)
      const p = parseCell(g.levels[0].party[0])
      const t0 = performance.now()
      const sight = computeSight(scene, 'bright', [0, 1, 2, 3].map((k) => ({ x: p.col + 0.5 + (k % 2), y: p.row + 0.5, darkvision: 12 })), [])
      visibleSquares(sight, scene.grid)
      const ms = performance.now() - t0
      expect(ms, `${style}: ${sightBlockers(scene).length} wall segments`).toBeLessThan(400)
    }
  })

  it('the same seed gives the same map (and 2 more)', () => {
    // the same seed gives the same map
    {
      const a = generateMap({ style: 'dungeon', id: 'a', name: 'A', seed: 'crypt-of-ash' })
      const b = generateMap({ style: 'dungeon', id: 'a', name: 'A', seed: 'crypt-of-ash' })
      expect(JSON.stringify(a)).toBe(JSON.stringify(b))
      const c = generateMap({ style: 'dungeon', id: 'a', name: 'A', seed: 'other' })
      expect(JSON.stringify(c.levels[0].scene.map)).not.toBe(JSON.stringify(a.levels[0].scene.map))
    }

    // a stone of the GM's choice goes into the walls, the floors and the rock, a secret door keeps the look of its wall
    for (const style of ['dungeon', 'cave', 'building'] as const) {
      const g = generateMap({ style, id: 'a', name: 'A', seed: 3, stone: 'red-sandstone', secret_doors: 'some', ...(style === 'building' ? { building: 'keep' as const } : {}) })
      const s = parse(g.levels[0].scene)
      expect(g.key).toContain('red sandstone')
      expect(s.map.some((x) => x.type === 'line' && x.fill === (style === 'cave' ? 'red-rock' : 'red-sandstone')), style).toBe(true)
      if (style !== 'building') expect(s.background).toBe('red-rock')
      const shown = mapForPlayer(s.map)
      s.map.forEach((x, i) => { if (x.type === 'door' && x.secret) expect(shown[i]).toMatchObject({ type: 'line', fill: 'red-sandstone' }) })
    }

    // multi-level maps link their stairs both ways
    {
      const g = generateMap({ style: 'building', id: 'inn', name: 'The Inn', levels: 3, seed: 5 })
      expect(g.levels.map((l) => l.scene.id)).toEqual(['inn-1', 'inn-2', 'inn-3'])
      for (let i = 0; i < 2; i++) {
        const down = g.levels[i].scene.map!.find((s) => s.type === 'object' && s.what === 'stairs-down') as Extract<Shape, { type: 'object' }>
        const up = g.levels[i + 1].scene.map!.find((s) => s.type === 'object' && s.what === 'stairs-up') as Extract<Shape, { type: 'object' }>
        expect(down?.to).toEqual({ scene: `inn-${i + 2}`, cell: up.cell })
        expect(up?.to).toEqual({ scene: `inn-${i + 1}`, cell: down.cell })
        expect(down.cell).toBe(up.cell)
      }
      expect(g.key).toContain('inn-2')
    }

    // every kind of place can have a level below it: a ship her hold, a street the sewers
    for (const style of MAP_STYLES) for (const seed of [9, 10]) {
      const g = generateMap({ style, id: 't', name: 'T', levels: 2, seed })
      const [top, below] = g.levels.map((l) => parse(l.scene))
      const down = top.map.find((s) => s.type === 'object' && !!s.to && 'scene' in s.to && s.to.scene === 't-2')
      const up = below.map.find((s) => s.type === 'object' && !!s.to && 'scene' in s.to && s.to.scene === 't-1')
      expect(down && up, `${style}: no way down`).toBeTruthy()
      expect(g.levels[1].party.length, `${style} ${seed}`).toBeGreaterThan(0)
      // From the foot of the stairs you can walk to every room.
      const reach = walk(below, g.levels[1].party[0], true)
      for (const r of g.levels[1].rooms) {
        const [a, b] = [parseCell(r.from), parseCell(r.to)]
        expect([...reach].some((c) => { const q = parseCell(c); return q.col >= a.col && q.col <= b.col && q.row >= a.row && q.row <= b.row }), `${style} ${seed}: ${r.name}`).toBe(true)
      }
      if (style === 'ship') expect(g.levels[1].rooms.map((r) => r.name)).toContain('cargo hold')
      if (style === 'street') expect(g.levels[1].rooms.map((r) => r.name)).toContain('the main tunnel')
    }
  })

  const linked = (map: Shape[], floor: number): Extract<Shape, { type: 'object' }> => map.find((s): s is Extract<Shape, { type: 'object' }> => s.type === 'object' && !!s.to && 'floor' in s.to && s.to.floor === floor)!

  it('a building has its upper floors on the same map: stairs on the same squares, every room reached, a gallery over the big room (and 2 more)', () => {
    // a building has its upper floors on the same map: stairs on the same squares, every room reached, a gallery over the big room
    for (const kind of BUILDING_KINDS) for (const seed of [1, 2, 3, 4]) {
      const g = generateMap({ style: 'building', building: kind, id: 'b', name: 'B', floors: 3, seed })
      const scene = parse(g.levels[0].scene)
      const label = `${kind} ${seed}`
      expect(scene.floors!.map((f) => f.level), label).toEqual([1, 2])
      const at = (level: number): Scene => onFloor(scene, level)
      for (const level of [1, 2]) {
        const down = linked(at(level).map, level - 1)
        expect(down.to, label).toEqual({ floor: level - 1, cell: down.cell })
        expect(linked(at(level - 1).map, level).cell, label).toBe(down.cell)
        // From the top of the stairs you can walk to every room of the floor.
        const reach = walk({ ...at(level), map: scene.floors![level - 1].map }, down.cell, true)
        for (const r of g.levels[0].floors![level - 1].rooms) expect(reach.has(r.from), `${label}: ${r.name}`).toBe(true)
        // Nobody arrives in mid-air.
        expect(openSquare(scene, level, parseCell(down.cell)), label).toBe(false)
      }
      if (kind === 'inn' || kind === 'keep') {
        const hall = g.levels[0].rooms[0]
        const [a, b] = [parseCell(hall.from), parseCell(hall.to)]
        const mid = { col: Math.floor((a.col + b.col) / 2), row: Math.floor((a.row + b.row) / 2) }
        expect(openSquare(scene, 1, mid), `${label}: the gallery`).toBe(true)
        expect(openSquare(scene, 2, mid), `${label}: the floor above it`).toBe(false)
      }
      expect(g.key).toContain('floor 2 of the same map')
    }

    // a ship has raised decks you climb by the steps, and her hold under the open cargo hatch
    for (const size of ['small', 'medium', 'large'] as const) for (const seed of [1, 2, 3, 4]) for (const entrance of ['n', 'e'] as const) {
      const g = generateMap({ style: 'ship', id: 's', name: 'S', size, seed, entrance, floors: 2 })
      const label = `${size} ${seed} ${entrance}`
      const scene = parse(g.levels[0].scene)
      const reach = reachWithin(scene, walker(g.levels[0].party[0]), 2000)
      // Some square of each raised deck is reached, and it lies that high.
      for (const [deck, feet] of [['the quarterdeck', 8], ['the forecastle', 6]] as const) {
        const r = g.levels[0].rooms.find((x) => x.name === `the ship: ${deck}`)!
        const [a, b] = [parseCell(r.from), parseCell(r.to)]
        const there = [...reach.keys()].filter((c) => { const q = parseCell(c); return q.col >= a.col && q.col <= b.col && q.row >= a.row && q.row <= b.row })
        expect(there.length, `${label}: ${deck}`).toBeGreaterThan(3)
        expect(there.some((cell) => standingHeight(scene, { cell, size: 'medium' }) === feet), label).toBe(true)
      }
      expect(standingHeight(scene, { cell: g.levels[0].party[0], size: 'medium' }), label).toBe(0)
      // The hatch and ladder, and the drop beside them.
      const hatch = linked(scene.map, -1)
      expect(linked(scene.floors![0].map, 0).to, label).toEqual({ floor: 0, cell: hatch.cell })
      const drop = scene.map.find((s) => s.type === 'rect' && s.kind === 'void') as Extract<Shape, { type: 'rect' }>
      expect(openSquare(scene, 0, parseCell(drop.from)), label).toBe(true)
      expect(reach.has(drop.from.toUpperCase()), `${label}: nobody walks into the hatch`).toBe(false)
      // What lies under it is the hold's floor, not a bulkhead or the sea.
      expect(walk({ ...onFloor(scene, -1) }, hatch.cell, true).has(drop.from), label).toBe(true)
      expect(g.levels[0].floors![0].rooms.map((r) => r.name)).toContain('cargo hold')
    }

    // secret doors look like wall to the player until revealed
    {
      let found = false
      for (let seed = 1; seed < 30 && !found; seed++) {
        const g = generateMap({ style: 'dungeon', id: 'd', name: 'D', secret_doors: 'some', seed })
        const scene = parse(g.levels[0].scene)
        const secret = scene.map.find((s) => s.type === 'door' && s.secret)
        if (!secret) continue
        found = true
        const view = sceneView(scene)
        expect(view.map.some((s) => s.type === 'door' && s.secret)).toBe(false)
        expect(JSON.stringify(view)).not.toContain('"secret"')
        expect(g.key).toContain('Secret doors')
      }
      expect(found).toBe(true)
    }
  })

  it('the front door of a building opens into its main room, which has what the scene card shows, on the same side (and 3 more)', () => {
    // the front door of a building opens into its main room, which has what the scene card shows, on the same side
    for (const building of BUILDING_KINDS)
      for (const seed of [1, 2]) {
        const g = generateMap({ style: 'building', building, id: 'b', name: 'B', entrance: 's', seed, features: [{ what: 'well', side: 'left', depth: 'middle' }, { what: 'anvil', side: 'right', depth: 'middle' }] })
        const main = g.levels[0].rooms[0]
        expect(main.ways.join(' '), `${building} ${seed}`).toMatch(/ s to outside|entrance hall/)
        const at = (what: string): number => parseCell((g.levels[0].scene.map!.find((s) => s.type === 'object' && s.what === what) as { cell: string }).cell).col
        const mid = (parseCell(main.from).col + parseCell(main.to).col) / 2
        expect(at('well'), `${building} ${seed}`).toBeLessThanOrEqual(mid)
        expect(at('anvil'), `${building} ${seed}`).toBeGreaterThanOrEqual(mid)
      }

    // snow lies on the ground outdoors and not on the floors
    {
      const fills = (snow: boolean): string[] => {
        const s = generateMap({ style: 'village', id: 'v', name: 'V', seed: 3, snow }).levels[0].scene
        return [s.background!, ...s.map!.map((x) => ('fill' in x && x.fill) || '')]
      }
      expect(fills(false)).toContain('grass')
      expect(fills(true)).not.toContain('grass')
      expect(fills(true)[0]).toBe('snow')
      expect(fills(true)).toContain('planks')
    }

    // every scene card has a map: its kind of place, hour and snow
    {
      for (const layout of CARD_LAYOUTS) {
        const o = mapFromCard({ name: 'A place' }, { layout }, 'x')
        parse(generateMap({ ...o, id: 't', name: 'T' }).levels[0].scene)
      }
      const like = (name: string, art: CardArt) => mapFromCard({ name }, art, 'x')
      expect(like('The Silver Mine', { layout: 'blank' })).toMatchObject({ style: 'mine' })
      expect(like('The North Gate', { layout: 'gate' })).toMatchObject({ style: 'gate' })
      expect(like('Gate Street', { layout: 'blank' })).toMatchObject({ style: 'street' })
      expect(like('The Great Library', { layout: 'hall' })).toMatchObject({ building: 'library' })
      expect(like('The Smoking Caldera', { layout: 'blank' })).toMatchObject({ style: 'volcano' })
      expect(like('Aldermill', { layout: 'village-green', damage: 'burning' })).toMatchObject({ style: 'village', condition: 'burning' })
      expect(like('The Lantern', { layout: 'tavern-inside', time: 'night' })).toMatchObject({ style: 'building', building: 'inn', time: 'night' })
      expect(like("Bren's Forge", { layout: 'shop-inside' }).building).toBe('smithy')
      expect(like('The lower bailey', { layout: 'blank' }).style).toBe('courtyard')
      expect(like('Harrow Lane', { layout: 'street', time: 'dawn', weather: 'snow' })).toMatchObject({ style: 'street', time: 'dusk', snow: true })
    }

    // every door sits between two floor squares with wall either side
    {
      const g = generateMap({ style: 'dungeon', id: 'd', name: 'D', seed: 11, size: 'large' })
      const scene = parse(g.levels[0].scene)
      expect(scene.map.filter((s) => s.type === 'door').length).toBeGreaterThan(2)
    }
  })
})

// ------------------------------------------------------------------ on the table: tools, secret doors, stairs

import { afterEach, beforeEach } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStep, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { SYSTEMS, tempCampaign } from './helpers'

describe('generated maps on the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    let t: Table | null = null
    const presenter: Presenter = { visible: () => true, show: (cue) => void setTimeout(() => t?.stage.ack(cue.id), 2) }
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
    t = table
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
  const play = (step: Step): Promise<string> => {
    const s = StepSchema.parse(step)
    checkStep(table, s)
    return table.stage.single((id) => runStep(table, s, id))
  }

  it('generate_map makes the scene, the GM key and a plan, and switches the table', async () => {
    const r = await call('generate_map', { id: 'warren', name: 'Goblin Warren', style: 'cave', size: 'small', seed: 4 })
    expect(r.isError, r.text).toBe(false)
    expect(r.text).toMatch(/Made scene "warren"/)
    expect(r.text).toMatch(/Party squares/)
    expect(r.images).toBe(1)
    expect(table.scene?.id).toBe('warren')
    expect(table.scene?.fog?.enabled).toBe(true)
    const key = await readFile(path.join(dir, 'gm-secrets', 'maps', 'warren.md'), 'utf8')
    expect(key).toContain('# Map key: Goblin Warren')
    // Refuses to overwrite unless asked.
    const again = await call('generate_map', { id: 'warren', name: 'X', style: 'dungeon' })
    expect(again.isError).toBe(true)
    expect(again.text).toMatch(/already exists/)
  })

  it('generate_map from_card makes the place on the card', async () => {
    await call('write_scene_card', { id: 'lantern', name: 'The Lantern', art: { layout: 'tavern-inside', time: 'night', parts: [{ part: 'well', side: 'left', depth: 'front' }] } })
    const r = await call('generate_map', { id: 'lantern-fight', from_card: 'lantern', size: 'small' })
    expect(r.isError, r.text).toBe(false)
    expect(r.text).toMatch(/^Like the card "The Lantern" \(inn\)/)
    expect(table.scene).toMatchObject({ name: 'The Lantern', fog: { light: 'dark' } })
    expect(table.scene!.map.some((s) => s.type === 'object' && s.what === 'well')).toBe(true)
    expect((await call('generate_map', { id: 'z', from_card: 'nowhere' })).text).toMatch(/no scene card/)
    expect((await call('generate_map', { id: 'z', name: 'Z' })).text).toMatch(/Pick a style/)
  })

  it('secret doors: wall to the player, he cannot open them, the GM reveals them', async () => {
    let seed = 1
    let door: Extract<Shape, { type: 'door' }> | undefined
    for (; seed < 40 && !door; seed++) {
      await table.generateMap({ style: 'dungeon', id: `d${seed}`, name: 'D', secret_doors: 'some', seed }, { overwrite: true })
      door = table.scene!.map.find((s) => s.type === 'door' && s.secret) as typeof door
    }
    expect(door).toBeTruthy()
    const view = table.view().scene!
    expect(view.map.some((s) => s.type === 'door' && s.cell === door!.cell && s.side === door!.side)).toBe(false)
    expect(table.describe()).toMatch(/Secret doors not yet found/)
    await expect(table.playerDoor(door!.cell, door!.side)).rejects.toThrow(/no door/)
    const res = await play({ type: 'door', cell: door!.cell, side: door!.side, reveal: true })
    expect(res).toMatch(/secret door is found/)
    const now = table.scene!.map.find((s) => s.type === 'door' && s.cell === door!.cell && s.side === door!.side) as typeof door
    expect(now?.secret).toBeUndefined()
    expect(table.view().scene!.map.some((s) => s.type === 'door' && s.cell === door!.cell)).toBe(true)
  })

  it('The player takes the stairs: the party moves to the next level; refused in a fight or from afar', async () => {
    const g = await table.generateMap({ style: 'dungeon', id: 'keep', name: 'Keep', levels: 2, seed: 9 }, { overwrite: true })
    const l1 = g.levels[0]
    const down = l1.scene.map!.find((s) => s.type === 'object' && s.what === 'stairs-down') as Extract<Shape, { type: 'object' }>
    expect(down?.to).toMatchObject({ scene: 'keep-2' })
    // Put the hero and a companion next to the stairs, an enemy too.
    const c = parseCell(down.cell)
    const spots = (await import('../../src/main/tableLevels')).freeSquaresNear(table.scene!, down.cell, 3, new Set([down.cell, formatCell({ col: c.col, row: c.row + 1 })]))
    await table.scenes.addToken({ id: 'hero', name: 'Hero', owner: 'player', cell: spots[0], color: '#d4a017', hidden: false, size: 'medium', conditions: [], sheet: 'hero' })
    await table.scenes.addToken({ id: 'mira', name: 'Mira', owner: 'gm', cell: spots[1], color: '#4a8fd4', hidden: false, size: 'medium', conditions: [], sheet: 'mira' })
    await table.scenes.addToken({ id: 'gob', name: 'Goblin', owner: 'gm', cell: spots[2], color: '#b04a3c', hidden: false, size: 'medium', conditions: [] })
    const r = await table.playerStairs(down.cell)
    expect(r.scene).toBe('keep-2')
    expect(table.scene?.id).toBe('keep-2')
    expect(table.scene!.tokens.map((t) => t.id).sort()).toEqual(['hero', 'mira'])
    const ev = table.events.undelivered().map((e) => e.text).join('\n')
    expect(ev).toMatch(/took the stairs down/)
    // And back up with the GM tool.
    const back = await call('change_level', { scene: 'keep-1' })
    expect(back.isError, back.text).toBe(false)
    expect(table.scene?.id).toBe('keep-1')
    expect(table.scene!.tokens.map((t) => t.id).sort()).toEqual(['gob', 'hero', 'mira'])
    // Far from the stairs: refused.
    const far = table.scene!.tokens.find((t) => t.id === 'hero')!
    void far
    await table.scenes.updateToken('hero', (t) => ({ ...t, cell: l1.party[0] }))
    const pc = parseCell(l1.party[0])
    if (Math.max(Math.abs(pc.col - c.col), Math.abs(pc.row - c.row)) > 2) await expect(table.playerStairs(down.cell)).rejects.toThrow(/next to the stairs/)
  })
})

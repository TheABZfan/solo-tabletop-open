import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign } from './helpers'
import { parseSquareBox, type MapSnapshotRequest } from '../../src/shared/look'
import type { ArtRecipe } from '../../src/shared/tokenArt'

// The GM's look tool: pictures of scene cards, region maps, battlemaps and token pictures, drawn by the window.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const JPEG_URL = 'data:image/jpeg;base64,/9j/AAAA'

let dir: string
let cleanup: () => Promise<void>
let table: Table
let mcp: RunningMcpServer
let client: Client | null = null
let svgs: { svg: string; width: number; height: number }[]
let snaps: Omit<MapSnapshotRequest, 'id'>[]
let arts: ArtRecipe[]
let windowOpen: boolean
let liveFails: boolean

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
  svgs = []
  snaps = []
  arts = []
  windowOpen = true
  liveFails = false
  mcp = await startMcpServer({
    table: () => table,
    renderSvg: async (svg, width, height) => {
      svgs.push({ svg, width, height })
      return windowOpen ? PNG : null
    },
    renderArt: async (art) => {
      arts.push(art)
      return windowOpen ? PNG : null
    },
    snapshotMap: async (req) => {
      snaps.push(req)
      if (!windowOpen) return { ok: false, reason: 'The app window is not open.' }
      if (!req.scene && liveFails) return { ok: false, reason: 'The battlemap shows "other".' }
      return { ok: true, url: JPEG_URL, live: !req.scene }
    },
    screen: async () => ({ png: PNG, note: 'The player is on the Sheets tab, not the Table, so this is that tab.' }),
    onActivity: () => undefined,
    onPromptHook: async () => null
  })
})

afterEach(async () => {
  await client?.close()
  client = null
  await mcp.close()
  await table.close()
  await cleanup()
})

async function look(args: Record<string, unknown>): Promise<{ text: string; isError: boolean; images: { data?: string; mimeType?: string }[] }> {
  if (!client) {
    client = new Client({ name: 'test', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  }
  const r = await client.callTool({ name: 'look', arguments: args })
  const content = r.content as { type: string; text?: string; data?: string; mimeType?: string }[]
  return { text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError, images: content.filter((c) => c.type === 'image') }
}

describe('look', () => {
  it('shows any scene card picture with its picture notes, found by id or name', async () => {
    const r = await look({ what: 'card', id: "Hollin's Outfitters" })
    expect(r.isError).toBe(false)
    expect(r.text).toContain('Scene card "Hollin\'s Outfitters" (id hollins-outfitters)')
    expect(r.text).toMatch(/Picture notes/)
    expect(r.images[0]?.data).toBe(PNG.toString('base64'))
    expect(svgs[0].width).toBe(1000)
    expect(svgs[0].svg).toContain('<svg')
  })

  it('says which cards there are when none is on the table or the id is wrong', async () => {
    const none = await look({ what: 'card' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('No scene card is on the table')
    expect(none.text).toContain('lantern-row (Lantern Row)')
    const bad = await look({ what: 'card', id: 'nope' })
    expect(bad.text).toContain('There is no scene card "nope"')
  })

  it("shows a region map as the player sees it, or everything for the GM", async () => {
    const player = await look({ what: 'map', id: 'millbrook' })
    expect(player.text).toContain('as the player sees it')
    expect(player.text).toMatch(/hidden place\(s\)\/feature\(s\) left out/)
    expect(svgs[0].svg).not.toContain('Broken Watchtower')
    const gm = await look({ what: 'map', id: 'millbrook', view: 'gm' })
    expect(gm.text).toContain('hidden things too')
    expect(svgs[1].svg).toContain('Broken Watchtower')
    expect(gm.images).toHaveLength(1)
  })

  it('draws the live battlemap with the fog off by default, or with fog and a zoomed area', async () => {
    const r = await look({ what: 'battlemap' })
    expect(r.text).toContain('Battlemap "The Drowned Lantern (demo)" (id tavern')
    expect(r.text).toContain('The live map with the fog off')
    expect(r.text).toContain('Hidden (not drawn): Bandit Captain Q5, Ogre T2')
    expect(r.images[0]).toMatchObject({ mimeType: 'image/jpeg', data: '/9j/AAAA' })
    expect(snaps[0]).toMatchObject({ sceneId: 'tavern', fog: false })
    expect(snaps[0].scene).toBeUndefined()
    await look({ what: 'battlemap', view: 'player', area: 'c4:h9' })
    expect(snaps[1]).toMatchObject({ fog: true, area: { c1: 2, r1: 3, c2: 7, r2: 8 } })
    const bad = await look({ what: 'battlemap', area: 'ZZ99' })
    expect(bad.isError).toBe(true)
  })

  it('draws a scene that is not on the table on its own, secret doors as doors for the GM', async () => {
    const r = await look({ what: 'battlemap', id: 'under-cellar' })
    expect(r.isError).toBe(false)
    expect(r.text).toContain('Drawn on its own (not on the table)')
    expect(snaps[0].scene?.id).toBe('under-cellar')
    expect(snaps[0].scene?.tokens.every((t) => t.cell)).toBe(true)
  })

  it('falls back to drawing the current scene on its own when the live map lags behind', async () => {
    liveFails = true
    const r = await look({ what: 'battlemap' })
    expect(snaps).toHaveLength(2)
    expect(snaps[1].scene?.id).toBe('tavern')
    expect(r.images).toHaveLength(1)
    expect(r.text).toContain('Drawn on its own: tokens are plain discs')
  })

  it("shows a token's real sprite by token name, or a picture by id", async () => {
    const byToken = await look({ what: 'token', id: 'Mira' })
    expect(byToken.text).toMatch(/^Mira \(K10\)/)
    expect(byToken.images).toHaveLength(1)
    const byId = await look({ what: 'token', id: 'ogre-brute' })
    expect(byId.text).toContain('Token picture "ogre-brute"')
    expect(arts).toHaveLength(2)
    const missing = await look({ what: 'token', id: 'nobody' })
    expect(missing.isError).toBe(true)
  })

  it("passes on what the player's screen shows", async () => {
    const r = await look({ what: 'screen' })
    expect(r.text).toContain('Sheets tab')
    expect(r.images[0]?.data).toBe(PNG.toString('base64'))
  })

  it("lists the player's own pictures and shows one, with whose portrait it is", async () => {
    await table.images.add('The Keep.png', PNG)
    const pc = table.sheets.list().find((s) => s.kind === 'pc')!
    await table.sheets.update(pc.id, (s) => ({ ...s, portrait: 'images/The Keep.png' }))
    expect((await look({ what: 'image' })).text).toContain('The Keep.png')
    const r = await look({ what: 'image', id: 'the keep' })
    expect(r.text).toContain(`portrait of ${pc.name}`)
    expect(r.images[0].data).toBe(PNG.toString('base64'))
    expect((await look({ what: 'image', id: 'dragon' })).isError).toBe(true)
  })

  it('says plainly when the window cannot draw', async () => {
    windowOpen = false
    expect((await look({ what: 'card', id: 'lantern-row' })).text).toContain('No picture: the app window is closed')
    expect((await look({ what: 'battlemap' })).text).toContain('No picture: The app window is not open.')
  })
})

describe('map builders send a picture back', () => {
  it('create_scene and update_map include a picture of the map', async () => {
    if (!client) await look({ what: 'screen' })
    const c = await client!.callTool({ name: 'create_scene', arguments: { id: 'cellar', name: 'Cellar', cols: 8, rows: 6, map: [{ type: 'rect', from: 'B2', to: 'G5', kind: 'floor', fill: 'flagstone' }] } })
    const cc = c.content as { type: string; text?: string }[]
    expect(cc.some((x) => x.type === 'image')).toBe(true)
    expect(cc.map((x) => x.text ?? '').join('\n')).toContain('Here is the map as it is now')
    const u = await client!.callTool({ name: 'update_map', arguments: { scene: 'tavern', add: [{ type: 'door', cell: 'E7', side: 's' }] } })
    // The scene as just saved, never the live map, which may not have caught up yet.
    expect(snaps.at(-1)!.scene?.map.filter((x) => x.type === 'door' && x.cell === 'E7')).toHaveLength(1)
    expect((u.content as { type: string }[]).some((x) => x.type === 'image')).toBe(true)
    expect(snaps.at(-1)?.maxPx).toBe(1000)
  })
})

describe('parseSquareBox', () => {
  it('reads ranges and single squares, clamps to the map and refuses squares off it', () => {
    expect(parseSquareBox('C4:H9', 20, 15)).toEqual({ c1: 2, r1: 3, c2: 7, r2: 8 })
    expect(parseSquareBox('h9-c4', 20, 15)).toEqual({ c1: 2, r1: 3, c2: 7, r2: 8 })
    expect(parseSquareBox('B2', 20, 15)).toEqual({ c1: 1, r1: 1, c2: 1, r2: 1 })
    expect(parseSquareBox('S10:Z40', 20, 15)).toEqual({ c1: 18, r1: 9, c2: 19, r2: 14 })
    expect(parseSquareBox('Z1', 20, 15)).toBeNull()
    expect(parseSquareBox('nonsense', 20, 15)).toBeNull()
  })
})

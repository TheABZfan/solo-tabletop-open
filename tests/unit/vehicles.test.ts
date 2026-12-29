import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign } from './helpers'
import { planRoute } from '../../src/shared/movement'
import { BOAT_MATCH, isVehicle, roomAboard, seatsAboard, settleAboard, vehicleKind } from '../../src/shared/vehicleRides'
import { suggestBoat, drawBoat, BOAT_KINDS, BOAT_PRESETS } from '../../src/shared/creatures/boats'
import { autoRecipe } from '../../src/shared/spriteRules'
import { tokenView, type Token } from '../../src/shared/scene'
import { toolAllowed } from '../../src/shared/gameSystems'

const tok = (id: string, cell: string, more: Partial<Token> = {}): Token =>
  ({ id, name: id, owner: 'gm', cell, color: '#888888', hidden: false, size: 'medium', conditions: [], ...more }) as Token

describe('vehicles carry tokens (shared rules)', () => {
  it('knows vehicles and boats by kind, and boats by a name that ends with one (and 5 more)', () => {
    // knows vehicles and boats by kind, and boats by a name that ends with one
    expect(vehicleKind({ name: 'Hay Cart', kind: 'vehicle' })).toBe('land')
    expect(vehicleKind({ name: 'Fishing Boat 2', kind: 'vehicle' })).toBe('boat')
    expect(vehicleKind({ name: 'The Grey Gull', kind: 'boat' })).toBe('boat')
    expect(vehicleKind({ name: 'Bandit', kind: 'humanoid' })).toBeNull()
    expect(BOAT_MATCH.test("Ship's Captain")).toBe(false)
    expect(BOAT_MATCH.test('Raider Longship')).toBe(true)
    expect(roomAboard({ size: 'large' })).toBe(4)
    expect(roomAboard({ size: 'huge' })).toBe(9)

    // gets tokens on and off by where they stand, and carries riders when the vehicle moves
    {
      const cart = tok('cart', 'B2', { kind: 'vehicle', size: 'large' })
      const a = tok('a', 'A1')
      // a steps onto the cart
      let now = settleAboard([cart, a], [cart, { ...a, cell: 'C3' }])
      expect(now[1].aboard).toBe('cart')
      // the cart is pushed (any change of its square): a goes with it
      const before = now
      now = settleAboard(before, [{ ...cart, cell: 'E5' }, before[1]])
      expect(now[1]).toMatchObject({ cell: 'F6', aboard: 'cart' })
      // a steps off
      now = settleAboard(now, [now[0], { ...now[1], cell: 'H6' }])
      expect(now[1].aboard).toBeUndefined()
      // the cart goes away: anyone aboard is off
      const b = { ...tok('b', 'E5'), aboard: 'cart' }
      expect(settleAboard([cart, b], [b])[0].aboard).toBeUndefined()
    }

    // finds free places aboard, back first
    {
      const cart = tok('cart', 'B2', { kind: 'vehicle', size: 'large' })
      expect(seatsAboard(cart, [], [{ size: 'medium' }, { size: 'medium' }])).toEqual(['B3', 'C3'])
      expect(seatsAboard(cart, [tok('x', 'B3'), tok('y', 'C3'), tok('z', 'B2')], [{ size: 'medium' }, { size: 'medium' }])).toEqual(['C2', null])
      expect(seatsAboard(cart, [], [{ size: 'large' }])).toEqual(['B2'])
    }

    // a vehicle is no one's obstacle; it ignores its own riders; a boat keeps to water
    {
      const scene = {
        grid: { cols: 12, rows: 8 },
        map: [{ type: 'rect', from: 'E1', to: 'H8', kind: 'water' }] as never[],
        tokens: [tok('wagon', 'B2', { kind: 'vehicle', size: 'large' }), { ...tok('rider', 'B2'), aboard: 'wagon' }, tok('walker', 'A3', { owner: 'player' })]
      }
      // the player walks onto (and over) the GM's wagon
      expect(planRoute(scene, scene.tokens[2], ['C3']).path.slice(-1)).toEqual(['C3'])
      // the wagon moves with its rider on it
      expect(planRoute(scene, scene.tokens[0], ['B4']).path.slice(-1)).toEqual(['B4'])
      const punt = tok('punt', 'E2', { kind: 'boat', size: 'large' })
      const s2 = { ...scene, tokens: [punt] }
      expect(planRoute(s2, punt, ['G6']).path.slice(-1)).toEqual(['G6'])
      expect(() => planRoute(s2, punt, ['B2'])).toThrow(/boat keeps to water/)
      expect(planRoute(s2, punt, ['B2'], { throughWalls: true }).path.slice(-1)).toEqual(['B2'])
      // no water drawn: a boat goes anywhere
      expect(planRoute({ ...s2, map: [] }, punt, ['B2']).path.slice(-1)).toEqual(['B2'])
    }

    // the window learns which tokens are vehicles and who rides; riders make no footsteps
    expect(tokenView(tok('w', 'A1', { kind: 'vehicle', name: 'Wagon' } as Partial<Token>))).toMatchObject({ vehicle: 'land', steps: 'hooves' })
    expect(tokenView(tok('p', 'A1', { kind: 'boat' }))).toMatchObject({ vehicle: 'boat', steps: 'none' })
    expect(tokenView({ ...tok('r', 'A1'), aboard: 'w' })).toMatchObject({ aboard: 'w', steps: 'none' })

    // boat sprites: every kind draws, names pick the kind
    for (const k of BOAT_KINDS) {
      const d = drawBoat(BOAT_PRESETS.oak, { kind: k, boatman: true, cargo: 'mixed' }, 0.3)
      expect(d.body.length).toBeGreaterThan(200)
      expect(d.body).not.toMatch(/NaN|undefined/)
    }
    expect(suggestBoat('Black Galleon')?.options?.kind).toBe('galleon')
    // A ship that flies is a boat to look at, and keeps to no water.
    expect(suggestBoat('Crown Airship')?.options?.kind).toBe('airship')
    expect(vehicleKind({ name: 'Crown Airship', kind: 'boat' })).toBe('land')
    expect(suggestBoat('Punt')?.options?.kind).toBe('punt')
    expect(suggestBoat('River Barge')?.options?.kind).toBe('barge')
    expect(suggestBoat('Raider Longship')).toMatchObject({ preset: 'raider', options: { kind: 'longship', prow: 'dragon' } })
    expect(suggestBoat('Fishing Boat 3')?.options?.kind).toBe('rowboat')
    expect(autoRecipe({ name: 'Sailing Boat', type: 'boat' }).template).toBe('boat')
    expect(autoRecipe({ name: 'The Grey Gull', type: 'boat' }).template).toBe('boat')
    expect(autoRecipe({ name: "Ship's Captain", type: 'humanoid' }).template).toBe('person')
  })

  it('the vehicle tools are open to every game system', () => {
    for (const fam of ['dnd5e', 'pf2e'] as const) {
      expect(toolAllowed(fam, 'board_vehicle')).toBe(true)
      expect(toolAllowed(fam, 'leave_vehicle')).toBe(true)
    }
  })
})

describe('vehicle tools', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client | null = null

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
    mcp = await startMcpServer({ table: () => table, onActivity: () => undefined, onPromptHook: () => table.events.takeForGm() })
  })

  afterEach(async () => {
    await client?.close()
    client = null
    await mcp.close()
    await table.close()
    await cleanup()
  })

  async function call(name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
    if (!client) {
      client = new Client({ name: 'test', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    }
    const r = await client.callTool({ name, arguments: args })
    const content = r.content as { type: string; text?: string }[]
    return { text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError }
  }

  const at = (id: string): Token | undefined => table.scene?.tokens.find((t) => t.id === id)

  it('board, ride along (GM and the player), get off; boats keep to water', async () => {
    const c = await call('create_scene', {
      id: 'ford',
      name: 'The Ford',
      cols: 14,
      rows: 10,
      map: [{ type: 'rect', from: 'H1', to: 'K10', kind: 'water' }]
    })
    expect(c.isError).toBe(false)
    const cart = await call('add_token', { name: 'Hay Cart', cell: 'B2' })
    expect(cart.text).toMatch(/^Added Hay Cart \(id hay-cart\) at B2/)
    expect(at('hay-cart')).toMatchObject({ kind: 'vehicle', size: 'large' })
    await call('add_token', { name: 'Tam', cell: 'A1', owner: 'player' })
    await call('add_token', { name: 'Bryn', cell: 'D2', side: 'party' })
    await call('add_token', { name: 'Goat', cell: 'F8', kind: 'beast', side: 'neutral' })

    const b = await call('board_vehicle', { vehicle: 'Hay Cart', tokens: ['Tam', 'Bryn'] })
    expect(b.isError).toBe(false)
    expect(b.text).toContain('Aboard Hay Cart now: Tam B3, Bryn C3')
    expect(at('tam')?.aboard).toBe('hay-cart')

    const m = await call('move_token', { token: 'Hay Cart', to: 'B6' })
    expect(m.text).toContain('Tam and Bryn rode along (now Tam B7, Bryn C7)')
    expect(at('tam')).toMatchObject({ cell: 'B7', aboard: 'hay-cart', facing: 180 })
    expect(table.log.recent().at(-1)?.text).toBe('Hay Cart moves B2 → B6 (20 ft, carrying Tam and Bryn).')

    // The player drives: one of his tokens is aboard, so he may drag the cart.
    await table.playerMove('hay-cart', ['D6'])
    expect(at('bryn')?.cell).toBe('E7')
    // ...but not a cart with none of his tokens on it
    await call('add_token', { name: 'Old Wagon', cell: 'A9', size: 'large' })
    await expect(table.playerMove('old-wagon', ['C9'])).rejects.toThrow(/isn't yours to move/)

    const st = await call('get_table_state')
    expect(st.text).toMatch(/Hay Cart \(id hay-cart\).*vehicle \(room for 4 Medium\); aboard: Tam, Bryn/)
    expect(st.text).toMatch(/Tam \(id tam\).*aboard Hay Cart \(moves with it\)/)

    const full = await call('board_vehicle', { vehicle: 'Hay Cart', tokens: ['Goat', 'Tam'] })
    expect(full.isError).toBe(false)
    const l = await call('leave_vehicle', { vehicle: 'Hay Cart', tokens: ['Bryn'] })
    expect(l.isError).toBe(false)
    expect(at('bryn')?.aboard).toBeUndefined()
    expect(l.text).toContain('Still aboard Hay Cart: Tam, Goat')

    // A punt on the river: water only, and its passenger crosses with it.
    await call('add_token', { name: 'Punt', cell: 'H2' })
    expect(at('punt')).toMatchObject({ kind: 'boat', size: 'large' })
    const off = await call('move_token', { token: 'Punt', to: 'E2' })
    expect(off.isError).toBe(true)
    expect(off.text).toContain('A boat keeps to water')
    await call('leave_vehicle', { vehicle: 'Hay Cart', tokens: ['Tam'], to: ['G3'] })
    await call('board_vehicle', { vehicle: 'Punt', tokens: ['Tam'] })
    await call('move_token', { token: 'Punt', to: 'J8' })
    expect(at('tam')?.aboard).toBe('punt')
    const land = await call('leave_vehicle', { vehicle: 'Punt' })
    expect(land.isError).toBe(false)
    const tam = at('tam')!
    expect(tam.aboard).toBeUndefined()
    // dry land: the bank at column G or L
    expect(['G', 'L']).toContain(tam.cell[0])
    expect(isVehicle(at('punt')!)).toBe(true)
  })
})

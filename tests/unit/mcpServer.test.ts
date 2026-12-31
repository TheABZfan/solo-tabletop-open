import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { StepSchema } from '../../src/main/steps'
import { seededRng } from '../../src/main/dicePhysics'
import { RULES_FIXTURE, SYSTEMS, tempCampaign } from './helpers'
import { RulesLibrary } from '../../src/main/rules'

let dir: string
let cleanup: () => Promise<void>
let table: Table
let mcp: RunningMcpServer
let activity = 0
let client: Client | null = null

const PNG_FOR_ART = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
  activity = 0
  const rules = await RulesLibrary.open(RULES_FIXTURE)
  mcp = await startMcpServer({
    table: () => table,
    rules: () => rules,
    capture: async () => PNG,
    renderArt: async () => PNG_FOR_ART,
    onActivity: () => activity++,
    onPromptHook: () => table.events.takeForGm(),
    speechCheck: async (_t, lines) => (lines.some((l) => l.text.includes('HOLD')) ? 'NOT SHOWN YET. Check it.' : null),
    campaignsDir: () => path.dirname(dir)
  })
})

afterEach(async () => {
  await client?.close()
  client = null
  await mcp.close()
  await table.close()
  await cleanup()
})

async function connect(token = mcp.token): Promise<Client> {
  const c = new Client({ name: 'test', version: '0' })
  await c.connect(
    new StreamableHTTPClientTransport(new URL(mcp.url), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } }
    })
  )
  return c
}

async function call(name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean; content: { type: string; text?: string; data?: string }[] }> {
  client ??= await connect()
  const r = await client.callTool({ name, arguments: args })
  const content = r.content as { type: string; text?: string; data?: string }[]
  return { text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError, content }
}

function raw(
  headers: Record<string, string>,
  p = '/mcp',
  body: string = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: mcp.port, path: p, method: 'POST', headers: { 'content-type': 'application/json', ...headers } },
      (res) => {
        let data = ''
        res.on('data', (d) => (data += d))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }))
      }
    )
    req.on('error', reject)
    req.end(body)
  })
}

describe('MCP server', () => {
  it('listens on loopback with a long random token', () => {
    expect(mcp.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
    expect(mcp.hookUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/hooks\/prompt$/)
    expect(mcp.token).toMatch(/^[0-9a-f]{64}$/)
  })

  it('rejects wrong tokens, browser origins and foreign Host headers, on both endpoints', async () => {
    // rejects missing or wrong tokens, on both endpoints
    expect((await raw({})).status).toBe(401)
    expect((await raw({ authorization: 'Bearer nope' })).status).toBe(401)
    expect((await raw({ authorization: `Bearer ${mcp.token}x` })).status).toBe(401)
    expect((await raw({}, '/hooks/prompt', '{}')).status).toBe(401)
    await expect(connect('wrong')).rejects.toThrow()
    expect(activity).toBe(0)

    // rejects browser origins and foreign Host headers
    {
      const auth = { authorization: `Bearer ${mcp.token}` }
      expect((await raw({ ...auth, origin: 'https://evil.example' })).status).toBe(403)
      expect((await raw({ ...auth, host: `evil.example:${mcp.port}` })).status).toBe(403)
      expect((await raw({ ...auth, origin: 'https://evil.example' }, '/hooks/prompt', '{}')).status).toBe(403)
    }
  })

  it('lists all the Phase 2 to 7 tools', async () => {
    client = await connect()
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'ask_roll',
        'handout',
        'write_handout',
        'write_book',
        'add_token',
        'recall',
        'recent_log',
        'calendar',
        'calendar_entry',
        'pass_time',
        'hero_point',
        'player_note',
        'relations',
        'gm_guide',
        'create_scene',
        'get_events',
        'get_table_state',
        'initiative_end',
        'initiative_next',
        'initiative_set',
        'initiative_start',
        'list_scenes',
        'look_at_table',
        'look',
        'move_token',
        'move_tokens',
        'board_vehicle',
        'leave_vehicle',
        'remove_token',
        'roll_dice',
        'check_sight',
        'check_sheet',
        'kit',
        'set_scene',
        'set_token_hidden',
        'show_path',
        'update_map',
        'generate_map',
        'change_level',
        'change_floor',
        'show_floor',
        'update_token',
        'variety',
        'play_sequence',
        'say',
        'get_sheet',
        'get_class',
        'level_up',
        'write_class',
        'update_sheet',
        'spend_resource',
        'rest',
        'show_sheet',
        'npc_notes',
        'lookup_rules',
        'browse_rules',
        'rules_page',
        'backup_now',
        'finish_handover',
        'list_journal',
        'write_journal_tab',
        'organise_tabs',
        'write_npc_card',
        'name_check',
        'reveal_npc',
        'make_svg_token',
        'map_look',
        'company_colours',
        'make_pixel_token',
        'creature_sprites',
        'make_creature_sprite',
        'make_move',
        'list_token_art',
        'play_effect',
        'add_aura',
        'move_aura',
        'update_aura',
        'eidolon',
        'end_aura',
        'list_auras',
        'place_shape',
        'remove_shape',
        'list_shapes',
        'add_status',
        'end_status',
        'enemy_plan',
        'update_status',
        'list_statuses',
        'reveal_area',
        'hide_area',
        'set_fog',
        'set_door',
        'play_sound',
        'set_ambience',
        'play_music',
        'stop_audio',
        'cast_spell',
        'teleport',
        'spell_action',
        'save_sound',
        'save_cue_list',
        'fire_cue',
        'list_audio_files',
        'write_scene_card',
        'write_map',
        'mark_place',
        'show_view',
        'travel',
        'reveal_map',
        'world_overview',
        'search_lore',
        'read_lore',
        'place_loot',
        'get_loot',
        'update_loot',
        'give_item',
        'identify_item',
        'list_tables',
        'show_table',
        'roll_table',
        'write_table',
        'draw_encounter',
        'draw_magic_items',
        'draw_quest',
        'draw_summoner',
        'story_foe',
        'world_powers',
        'write_power',
        'world_turn',
        'prepared_look',
        'queue_news',
        'mark_news',
        'power_seen',
        'npc_dice',
        'secret_read',
        'secret_write',
        'secret_edit',
        'ask_oracle',
        'set_pronunciation',
        'list_pronunciations'
      ].sort()
    )
    expect(activity).toBeGreaterThan(0)
  })
})

describe('prompt hook', () => {
  const hook = (): Promise<{ status: number; body: string }> =>
    raw({ authorization: `Bearer ${mcp.token}` }, '/hooks/prompt', JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'hi' }))

  it('returns nothing when nothing happened', async () => {
    const r = await hook()
    expect(r.status).toBe(200)
    expect(JSON.parse(r.body)).toEqual({})
  })

  it("delivers the player's actions once, in Claude Code's format", async () => {
    await table.playerMove('hero', ['L10'])
    await table.roll([{ formula: '1d20+5', reason: 'Stealth' }], 'player')
    const r = await hook()
    const body = JSON.parse(r.body)
    expect(body.hookSpecificOutput.hookEventName).toBe('UserPromptSubmit')
    expect(body.hookSpecificOutput.additionalContext).toContain('The player moved Hero from J10 to L10 (10 ft).')
    expect(body.hookSpecificOutput.additionalContext).toMatch(/The player rolled 1d20\+5 for Stealth: 1d20 \[\d+\] \+ 5 = \d+\./)
    expect(JSON.parse((await hook()).body)).toEqual({})
  })
})

describe('tools', () => {
  it('move_token moves, reports distance, and accepts waypoints', async () => {
    const r = await call('move_token', { token: 'bandit', to: 'H8' })
    expect(r.isError).toBe(false)
    expect(r.text).toBe('Moved Bandit from H6 to H8 (10 ft).')
    const r2 = await call('move_token', { token: 'Bandit 2', to: 'M9', via: ['M7'] })
    expect(r2.text).toBe('Moved Bandit 2 from L6 to M9 via M7 (15 ft).')
    const onDisk = JSON.parse(await readFile(path.join(dir, 'scenes', 'tavern.json'), 'utf8'))
    expect(onDisk.tokens.find((t: { id: string }) => t.id === 'bandit-1').cell).toBe('H8')
  })

  it('move_tokens moves several tokens together and refuses a token listed twice', async () => {
    const r = await call('move_tokens', { moves: [{ token: 'Bandit', to: 'H8' }, { token: 'Bandit 2', to: 'M9', via: ['M7'] }] })
    expect(r.isError).toBe(false)
    expect(r.text).toBe('Moved Bandit from H6 to H8 (10 ft). Moved Bandit 2 from L6 to M9 via M7 (15 ft).')
    expect(table.log.recent().map((l) => l.text)).toEqual(['Bandit moves H6 → H8 (10 ft). Bandit 2 moves L6 → M7 → M9 (15 ft).'])
    const twice = await call('move_tokens', { moves: [{ token: 'Bandit', to: 'H9' }, { token: 'bandit-1', to: 'H10' }] })
    expect(twice.isError).toBe(true)
    expect(twice.text).toContain('Bandit is in move_together twice')
    expect(table.scene?.tokens.find((t) => t.id === 'bandit-1')?.cell).toBe('H8')
  })

  it('returns helpful errors instead of failing', async () => {
    const r = await call('move_token', { token: 'dragon', to: 'C4' })
    expect(r.isError).toBe(true)
    expect(r.text).toMatch(/no token called "dragon".*"Hero"/)
    const r2 = await call('move_token', { token: 'ogre', to: 'X16' })
    expect(r2.isError).toBe(true)
    expect(r2.text).toMatch(/large \(2×2 squares\).*A1 and W15/)
  })

  it('get_table_state and look_at_table describe the table; look adds a screenshot', async () => {
    const s = await call('get_table_state')
    expect(s.text).toContain('The Drowned Lantern (demo)')
    expect(s.text).toContain('Ogre (id ogre) at T2')
    const l = await call('look_at_table')
    const img = l.content.find((c) => c.type === 'image')
    expect(img?.data).toBe(PNG.toString('base64'))
    expect(await readFile(path.join(dir, 'last-look.png'))).toEqual(PNG)
  })

  it('create_scene, list_scenes, update_map and set_scene', async () => {
    const c = await call('create_scene', {
      id: 'cellar',
      name: 'Cellar',
      cols: 10,
      rows: 8,
      background: 'rock',
      map: [
        { type: 'rect', from: 'B2', to: 'I7', kind: 'floor', fill: 'flagstone' },
        { type: 'line', points: ['B2', 'J2', 'J8', 'B8', 'B2'] },
        { type: 'door', cell: 'E7', side: 's' }
      ]
    })
    expect(c.isError).toBe(false)
    expect(table.scene?.id).toBe('cellar')
    expect((await call('list_scenes')).text).toContain('* cellar: Cellar')
    const u = await call('update_map', { add: [{ type: 'circle', center: 'G4', radius: 1, kind: 'water' }], remove: [3] })
    expect(u.text).toBe('Scene "Cellar" now has 3 shapes.')
    expect(table.scene?.map.map((s) => s.type)).toEqual(['rect', 'line', 'circle'])
    // An object put in the wall finds a free square, and the GM hears where; the next change leaves it alone.
    const moved = await call('update_map', { add: [{ type: 'object', what: 'table', cell: 'I3' }] })
    expect(moved.text).toMatch(/Moved to the nearest free square: table I3 to H\d \(it stood in the wall\)/)
    expect((await call('update_map', { remove: [4] })).text).toBe('Scene "Cellar" now has 3 shapes.')
    const bad = await call('update_map', { add: [{ type: 'rect', from: 'A1', to: 'Z1' }] })
    expect(bad.isError).toBe(true)
    expect(bad.text).toMatch(/map shape #4 \(rect\).*off the map/)
    expect((await call('set_scene', { id: 'tavern' })).text).toContain('The Drowned Lantern')
  })

  it('add, update, hide and remove tokens', async () => {
    const a = await call('add_token', { name: 'Goblin', cell: 'F5', hp: { current: 7, max: 7 }, hidden: true })
    expect(a.text).toMatch(/^Added Goblin \(id goblin\) at F5, hidden from the player\. It wears an automatic sprite \(goblin\): goblin, skinny, leather.*shortsword/)
    expect(table.view().scene!.tokens.map((t) => t.id)).not.toContain('goblin')
    const u = await call('update_token', { token: 'goblin', hp_change: -4, add_conditions: ['Prone'], show_hp: 'bloodied' })
    expect(u.text).toBe('Updated Goblin. HP 3/7. Conditions: Prone.')
    await call('set_token_hidden', { token: 'Goblin', hidden: false })
    const v = table.view().scene!.tokens.find((t) => t.id === 'goblin')!
    expect(v).toMatchObject({ bloodied: true, conditions: ['Prone'] })
    expect(v.hp).toBeUndefined()
    expect((await call('remove_token', { token: 'goblin' })).text).toBe('Removed Goblin.')
  })

  it('roll_dice rolls publicly or in secret', async () => {
    const r = await call('roll_dice', { formula: '2d6+3', reason: 'Bandit attack' })
    expect(r.text).toMatch(/^Rolled \(Bandit attack\): 2d6 \[\d+, \d+\] \+ 3 = \d+$/)
    const s = await call('roll_dice', { formula: '1d20', secret: true })
    expect(s.text).toMatch(/^Secret roll: 1d20 \[\d+\] = \d+$/)
    expect(table.view().rolls).toHaveLength(1)
    const bad = await call('roll_dice', { formula: '3d7' })
    expect(bad.isError).toBe(true)
    expect(bad.text).toMatch(/no d7/)
  })

  it('runs initiative', async () => {
    const s = await call('initiative_start', {
      entries: [{ token: 'hero', init: 14 }, { token: 'bandit-1', bonus: 1 }, { name: 'Bandit Captain', init: 30, hidden: true }]
    })
    expect(s.text).toMatch(/^Round 1\. Initiative order:\n> 30 Bandit Captain \(hidden from the player\)/)
    const n = await call('initiative_next')
    expect(n.text).toMatch(/Round 1/)
    const set = await call('initiative_set', { entry: 'Bandit Captain', hidden: false })
    expect(set.text).not.toMatch(/hidden from the player/)
    await call('initiative_set', { entry: 'Mira', init: 9 })
    expect(table.combat.current!.entries.map((e) => e.name)).toContain('Mira')
    expect((await call('initiative_end')).text).toMatch(/Combat ended/)
    expect(table.view().combat.active).toBe(false)
  })

  it("gives the GM each creature's whole kit at the start of its turn", async () => {
    const s = await call('initiative_start', {
      entries: [{ name: 'Captain Vessa Rook', init: 30, hidden: true }, { token: 'hero', init: 14 }, { name: 'Mira', init: 9 }, { name: 'Gnawer', init: 2 }]
    })
    // The captain goes first: her card has her attacks worked out, her features by use, and asks for tactics.
    expect(s.text).toContain('KIT — Captain Vessa Rook (npc, sheet bandit-captain): HP 52/52; AC 15; speed 30 ft.; no conditions.')
    expect(s.text).toContain('Attacks: Scimitar +5, 1d6+3 slashing, 5 ft.; Pistol +5, 1d10+3 piercing, 30/90 ft..')
    expect(s.text).toMatch(/Actions: Multiattack: Two attacks/)
    expect(s.text).toMatch(/Reactions: Parry: When hit/)
    expect(s.text).toContain('Tactics: none written yet')
    // The player's turn: no card, but the reactions the GM's creatures have ready.
    const hero = await call('initiative_next')
    expect(hero.text).not.toContain('KIT —')
    expect(hero.text).toContain('Reactions your creatures have ready this turn (besides opportunity attacks; skip any already used this round): Captain Vessa Rook: Parry.')
    // A tactics note shows on the card.
    await call('update_sheet', { sheet: 'mira', set: { tactics: 'Keeps to range with the longbow; closes in only to shield the Hero.' } })
    const mira = await call('initiative_next')
    expect(mira.text).toContain('KIT — Mira (companion, sheet mira)')
    expect(mira.text).toContain('Longbow +4, 1d8+2 piercing, 150/600 ft. (Arrows 20/20)')
    expect(mira.text).toContain('Tactics: Keeps to range with the longbow; closes in only to shield the Hero.')
    expect(table.sheets.find('mira')!.tactics).toMatch(/^Keeps to range/)
    // A creature with no sheet gets a reminder to check its stat block.
    const gnawer = await call('initiative_next')
    expect(gnawer.text).toMatch(/KIT — Gnawer: no sheet/)
    // The kit tool shows any card again, mid-turn or for a reaction.
    expect((await call('kit', { who: 'Captain Vessa Rook' })).text).toMatch(/^KIT — Captain Vessa Rook/)
    expect((await call('kit', { who: 'mira' })).text).toContain('Tactics: Keeps to range')
    await call('update_sheet', { sheet: 'mira', set: { tactics: null } })
    expect(table.sheets.find('mira')!.tactics).toBeUndefined()
    await call('initiative_end')
  })

  it('show_path draws a measured path', async () => {
    const r = await call('show_path', { points: ['H6', 'J8', 'J10'], label: 'Bandit charge' })
    expect(r.text).toBe('Showing H6 → J8 → J10: 10 + 10 = 20 ft.')
    expect(table.view().paths[0].label).toBe('Bandit charge')
    await call('show_path', { clear: true })
    expect(table.view().paths).toEqual([])
  })

  it('get_events returns undelivered events, or history', async () => {
    expect((await call('get_events')).text).toBe('Nothing new since your last turn.')
    await table.playerMove('hero', ['J9'])
    expect((await call('get_events')).text).toContain('The player moved Hero from J10 to J9 (5 ft).')
    expect((await call('get_events')).text).toBe('Nothing new since your last turn.')
    expect((await call('get_events', { last: 5 })).text).toContain('The player moved Hero')
  })

  it('warns the GM about a broken file on every tool call', async () => {
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path.join(dir, 'combat.json'), '{ nope')
    await table.combat.load()
    const r = await call('get_table_state')
    expect(r.text).toMatch(/WARNING: combat.json is not valid JSON/)
  })
})

describe('Phase 3 tools', () => {
  it('play_sequence plays every step and returns the roll results', async () => {
    const r = await call('play_sequence', {
      steps: [
        { type: 'say', text: 'The bandit lunges.' },
        { type: 'move', token: 'Bandit', to: 'I9' },
        { type: 'roll', formula: '1d20+3', reason: 'Bandit attacks Hero' },
        { type: 'hp', token: 'Hero', change: -4 }
      ]
    })
    expect(r.isError).toBe(false)
    expect(r.text).toMatch(/^1\. Said: The bandit lunges\.\n2\. Moved Bandit from H6 to I9 \(15 ft\)\.\n3\. Rolled \(Bandit attacks Hero\): 1d20 \[\d+\] \+ 3 = \d+\n4\. Hero takes 4 damage/)
    expect(table.sheets.find('hero')?.hp.current).toBe(24)
  })

  it('play_sequence shows the GM a short list of steps, and gm_guide explains any of them in full', async () => {
    client = await connect()
    const tool = (await client.listTools()).tools.find((x) => x.name === 'play_sequence')!
    expect(JSON.stringify(tool).length).toBeLessThan(27_000) // every turn carries it; it was 51,600
    const shown = (tool.inputSchema.properties!.steps as { items: { anyOf: { properties: Record<string, { const?: string }> }[] } }).items.anyOf
    expect(shown.map((v) => [v.properties.type.const, Object.keys(v.properties)])).toEqual(
      StepSchema.options.map((o) => [o.shape.type.value, Object.keys(o.shape)])
    )
    const guide = await call('gm_guide', { topic: 'step-status' })
    expect(guide.text).toContain('hold-person')
    expect(guide.text).toContain('gm_guide step-aura')
    // What the short list leaves out is still checked.
    const bad = await call('play_sequence', { steps: [{ type: 'effect', from: 'Hero', to: 'Bandit', form: 'nonsense' }] })
    expect(bad.isError).toBe(true)
    expect(bad.text).toContain('form')
  })

  it('play_sequence refuses a bad step before anything plays', async () => {
    const r = await call('play_sequence', {
      steps: [
        { type: 'move', token: 'Bandit', to: 'I9' },
        { type: 'move', token: 'Nobody', to: 'A1' }
      ]
    })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('Step 2 (move): There is no token called "Nobody"')
    expect(r.text).toContain('Nothing was played.')
    expect(table.scene?.tokens.find((t) => t.id === 'bandit-1')?.cell).toBe('H6')
  })

  it('say and the single tools write the table log', async () => {
    await call('say', { text: 'Rain hammers the shutters.' })
    await call('move_token', { token: 'Bandit', to: 'H8' })
    expect(table.log.recent().map((l) => l.text)).toEqual(['Rain hammers the shutters.', 'Bandit moves H6 → H8 (10 ft).'])
  })

  it('the line check holds a say, and a sequence with one, before anything plays', async () => {
    const one = await call('say', { text: 'HOLD this line.' })
    expect(one.isError).toBe(false) // the check at work, not a failed call
    expect(one.text).toContain('NOT SHOWN YET')
    const seq = await call('play_sequence', { steps: [{ type: 'move', token: 'Bandit', to: 'H8' }, { type: 'say', text: 'HOLD it.' }] })
    expect(seq.isError).toBe(false)
    expect(seq.text).toContain('The whole sequence was held')
    expect(table.scene?.tokens.find((t) => t.id === 'bandit-1')?.cell).toBe('H6')
    expect(table.log.recent()).toEqual([])
    await call('say', { text: 'Checked, so it shows.' })
    expect(table.log.recent().map((l) => l.text)).toEqual(['Checked, so it shows.'])
  })

  it('journal tools: write, list, read and organise', async () => {
    expect((await call('write_journal_tab', { title: 'Rumours', group: 'Notes', content: '- [ ] Ghost ship' })).text).toBe(
      'Created journal tab "Rumours" (id rumours, group Notes).'
    )
    await call('write_journal_tab', { id: 'rumours', mode: 'section', heading: '## Docks', content: 'Smugglers' })
    const list = await call('list_journal')
    expect(list.text).toContain('- quests: "Quests" (group Quests, order 1, pinned')
    expect(list.text).toContain('- rumours: "Rumours"')
    expect((await call('list_journal', { id: 'rumours' })).text).toContain('## Docks\n\nSmugglers')
    expect((await call('organise_tabs', { tabs: [{ id: 'rumours', group: 'Places' }] })).text).toBe('Organised 1 tab.')
    expect((await call('organise_tabs', { tabs: [{ id: 'nope' }] })).isError).toBe(true)
  })

  it('NPC tools: write a hidden card, then reveal it', async () => {
    const w = await call('write_npc_card', { name: 'Dellan Marsh', tags: ['merchant'], attitude: 'friendly', body: 'A worried caravan master.' })
    expect(w.text).toBe('Created the card for Dellan Marsh (id dellan-marsh). It is hidden from the player until you reveal it.')
    expect(table.notes.view().npcs.some((c) => c.id === 'dellan-marsh')).toBe(false)
    expect((await call('reveal_npc', { id: 'Dellan Marsh' })).text).toBe("Dellan Marsh's card is now visible to the player.")
    expect(table.notes.view().npcs.some((c) => c.id === 'dellan-marsh')).toBe(true)
  })
})

describe('Phase 4 tools', () => {
  it('get_class, level_up and write_class', async () => {
    const list = await call('get_class')
    expect(list.text).toMatch(/- Fighter \(fighter, SRD 5\.2\): .*Champion/)
    expect((await call('get_class', { class: 'Paladin' })).text).toMatch(/Spellcasting: half-up caster, CHA/)
    const dry = await call('level_up', { sheet: 'hero', class: 'ranger' })
    expect(dry.text).toMatch(/Next: Ranger 4 \(character level 4\)/)
    const asiKey = /- "([^"]+)" Ability Score Improvement/.exec(dry.text)![1]
    const spKey = /- "([^"]+)" [^\n]*spell\(s\) up to level 1/.exec(dry.text)![1]
    const bad = await call('level_up', { sheet: 'hero', class: 'ranger', hp: 'fixed', picks: { [spKey]: ['Alarm'] } })
    expect(bad.text).toMatch(/^Not done: .*Ability Score Improvement/)
    const done = await call('level_up', { sheet: 'hero', class: 'ranger', hp: 7, picks: { [asiKey]: { asi: { wis: 2 } }, [spKey]: ['Alarm'] } })
    expect(done.text).toMatch(/Hero levelled up: Ranger 4 \(Hunter\)/)
    expect(table.sheets.find('hero')!.values.wis).toBe(16)
    const tw = await call('update_sheet', { sheet: 'hero', set: { tweaks: { hpPerLevel: 1, keep: ['Favored Enemy'] } } })
    expect(tw.isError).toBe(false)
    expect(table.sheets.find('hero')!.tweaks).toEqual({ hpPerLevel: 1, keep: ['Favored Enemy'] })
    const w = await call('write_class', { file: { schemaVersion: 1, id: 'hedge-pact-house', name: 'Hedge Pact', kind: 'subclass', parent: 'warlock', source: 'Homebrew' } })
    expect(w.text).toBe('Wrote campaign/classes/hedge-pact-house.json: Hedge Pact (subclass).')
  })

  it('get_sheet lists and reads sheets, with GM notes', async () => {
    const list = await call('get_sheet')
    expect(list.text).toMatch(/Hero \(sheet hero, pc\)/)
    expect(list.text).toMatch(/Captain Vessa Rook \(sheet bandit-captain, npc, HIDDEN from the player\)/)
    const one = await call('get_sheet', { sheet: 'Mira' })
    expect(one.text).toMatch(/Skills: .*Stealth \+6/)
    expect(one.text).toContain('owes Dellan a favour she hasn')
  })

  it('update_sheet creates, sets, adds, updates and removes', async () => {
    const c = await call('update_sheet', { create: { name: 'Tobin', kind: 'npc', hp: { current: 9, max: 9 }, values: { str: 13 } } })
    expect(c.text).toMatch(/Created Tobin's sheet \(id tobin, npc, hidden from the player\)/)
    const u = await call('update_sheet', {
      sheet: 'hero',
      set: { 'values.str': 14, 'hp.max': 30, gmNotes: 'secret' },
      add: { inventory: [{ name: 'Rope', qty: 1 }] },
      update: { resources: [{ name: 'Arrows', current: 12 }] },
      remove: { inventory: ['Quiver'] }
    })
    expect(u.isError).toBe(false)
    expect(u.text).toContain('max HP 28 → 30; Strength 12 → 14; Arrows 20/20 → 12/20')
    const s = table.sheets.find('hero')!
    expect(s.resources.find((r) => r.id === 'arrows')!.current).toBe(12)
    expect(s.inventory.some((i) => i.name === 'Rope')).toBe(true)
    expect(s.gmNotes).toBe('secret')
    const bad = await call('update_sheet', { sheet: 'hero', set: { 'values.str': 'strong' } })
    expect(bad).toMatchObject({ isError: true })
    expect(bad.text).toMatch(/values.str: give a number/)
  })

  it('spend_resource and rest', async () => {
    const r = await call('spend_resource', { sheet: 'hero', spell: "Hunter's Mark" })
    expect(r.text).toMatch(/Hero casts Hunter's Mark using Favored Enemy \(1\/2 left\) and is concentrating on it/)
    const r2 = await call('spend_resource', { sheet: 'hero', slot_level: 1, amount: 2 })
    expect(r2.text).toMatch(/2 level 1 spell slots \(1\/3 left\)/)
    const r3 = await call('rest', { sheets: ['hero', 'mira'], rest: 'long' })
    expect(r3.text).toMatch(/Hero finishes a long rest: .*Level 1 spell slots back to 3/)
    expect(r3.text).toMatch(/Mira finishes a long rest/)
    expect(table.sheets.find('hero')!.resources.find((x) => x.id === 'favored-enemy')!.current).toBe(2)
  })

  it('update_token routes HP to a linked sheet', async () => {
    const r = await call('update_token', { token: 'Mira', hp_change: -6 })
    expect(r.text).toMatch(/HP 10\/16/)
    expect(table.sheets.find('mira')!.hp.current).toBe(10)
    expect(table.scene!.tokens.find((t) => t.id === 'mira')!.hp).toBeUndefined()
  })

  it('npc_notes lists, adds, edits and deletes', async () => {
    expect((await call('npc_notes', { npc: 'mira', action: 'list' })).text).toMatch(/1\. \[GM\] Travelling with you/)
    expect((await call('npc_notes', { npc: 'mira', action: 'add', text: 'Fears deep water' })).text).toMatch(/2\. \[GM\] Fears deep water/)
    expect((await call('npc_notes', { npc: 'mira', action: 'edit', number: 2, text: 'Fears the sea' })).text).toMatch(/2\. \[GM\] Fears the sea/)
    expect((await call('npc_notes', { npc: 'mira', action: 'delete', number: 5 })).isError).toBe(true)
    expect((await call('npc_notes', { npc: 'mira', action: 'delete', number: 1 })).text).toMatch(/1\. \[GM\] Fears the sea/)
  })

  it('lookup_rules searches and reads the library', async () => {
    const r = await call('lookup_rules', { query: 'glimmer bolt' })
    expect(r.text).toMatch(/Glimmer Bolt \[spell, SRD\] full text: srd\/spells\/glimmer-bolt.md/)
    expect(r.text).toContain('A made-up spell used only by the tests.')
    expect((await call('lookup_rules', { read: 'srd/../secret.md' })).isError).toBe(true)
  })
})

describe('How a map is drawn', () => {
  it('map_look takes roofs off, sets the hour and falls back to the flat map; the player can turn roofs too', async () => {
    const made = await call('generate_map', { id: 'hamlet', name: 'Hamlet', style: 'village', seed: 'b', time: 'night' })
    expect(made.isError).toBe(false)
    const t = table!
    expect(t.view().scene!.look).toMatchObject({ time: 'night' })
    const first = (await call('map_look')).text
    const house = /Roofs: ([A-Z]+\d+) on/.exec(first)![1]
    expect((await call('map_look', { roof_off: [house], weather: 'snow', time: 'auto' })).text).toContain(`${house} off`)
    expect(t.scene!.look).toEqual({ roofs: 'on', open: [house], weather: 'snow' })
    await t.playerRoof(true, house)
    expect(t.scene!.look!.open).toBeUndefined()
    await t.playerRoof(false)
    expect((await call('map_look')).text).not.toContain(' on,')
    await expect(t.playerRoof(true, 'A1')).rejects.toThrow(/no house/)
    expect((await call('map_look', { flat: true })).text).toMatch(/plain flat map/)
    expect(t.view().scene!.look!.flat).toBe(true)
  })
})

describe('Continuity tools', () => {
  it('recall finds a fact in the campaign record, and recent_log gives the latest lines', async () => {
    const t = table!
    await t.notes.writeCard({ id: 'brother-anselm', name: 'Brother Anselm', body: '## Fixed facts\n- Lost his left eye at the ford, day 44.' })
    const r = await call('recall', { query: 'Anselm eye' })
    expect(r.isError).toBe(false)
    expect(r.text).toContain('npcs/brother-anselm.md')
    expect(r.text).toContain('day 44')
    const none = await call('recall', { query: 'zeppelin airship' })
    expect(none.text).toMatch(/Don't invent a past detail/)
    await t.logLine('gm', 'say', 'The bell rings twice.')
    const log = await call('recent_log', { lines: 10 })
    expect(log.text).toContain('The bell rings twice.')
  })

  it('gm_guide lists the guides and reads one', async () => {
    const list = await call('gm_guide', {})
    expect(list.text).toContain('- maps: Drawing and generating battle maps')
    expect((await call('gm_guide', { topic: 'maps' })).text).toContain('generate_map')
    expect((await call('gm_guide', { topic: '../gm-brief' })).text).toMatch(/No guide called/)
  })
})

describe('Fresh names across campaigns', () => {
  async function otherCampaign(): Promise<void> {
    const other = path.join(path.dirname(dir), 'Old Campaign')
    await mkdir(path.join(other, 'npcs'), { recursive: true })
    await mkdir(path.join(other, 'gm-secrets'), { recursive: true })
    await writeFile(path.join(other, 'campaign.json'), JSON.stringify({ schemaVersion: 1, name: 'Old Campaign', system: 'dnd5e-2024' }))
    await writeFile(
      path.join(other, 'npcs', 'basia.md'),
      '---\nname: Basia Wrena\ntags: [human, rogue]\nrevealed: true\n---\n\n## Fixed facts\n\n- A barge-master\'s daughter.\n'
    )
    await writeFile(path.join(other, 'npcs', 'hidden.md'), '---\nname: Morwenna Hidden\nrevealed: false\n---\n\nNot met yet.\n')
    await writeFile(path.join(other, 'gm-secrets', 'plan.md'), 'The villain is Morwenna.')
  }

  it('name_check flags names the player met in another campaign, near misses and stock names, never hidden people', async () => {
    await otherCampaign()
    client = await connect()
    const wren = await call('name_check', { name: 'Wren Tallow' })
    expect(wren.text).toContain('TOO CLOSE')
    expect(wren.text).toContain('Basia Wrena, Old Campaign')
    expect(wren.text).toContain('STOCK NAME: Wren')
    expect((await call('name_check', { name: 'Basia Brask' })).text).toContain('TAKEN')
    expect((await call('name_check', { name: 'Morwenna Vell' })).text).toContain('is fresh')
    const cast = await call('name_check')
    expect(cast.text).toContain('Basia Wrena')
    expect(cast.text).toContain("barge-master's daughter")
    expect(cast.text).not.toContain('Morwenna')
    expect(cast.text).not.toContain('villain')
  })

  it('a new NPC card with an echoing name comes back with a warning; updates and fresh names do not', async () => {
    await otherCampaign()
    client = await connect()
    const w = await call('write_npc_card', { name: 'Basia Fenn', body: 'A boatwoman.' })
    expect(w.text).toContain('TAKEN')
    expect(w.text).toContain('rename them now')
    expect((await call('write_npc_card', { name: 'Basia Fenn', body: 'Changed.' })).text).not.toContain('TAKEN')
    expect((await call('write_npc_card', { name: 'Hedda Brask', body: 'A ropemaker.' })).text).not.toMatch(/TAKEN|CLOSE|STOCK/)
  })
})

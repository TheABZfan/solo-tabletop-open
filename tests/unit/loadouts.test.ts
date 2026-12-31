import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { seededRng } from '../../src/main/dicePhysics'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { playerSheetAction } from '../../src/main/sheetActions'
import { isMultiStep, runMultiStep, type Step } from '../../src/main/steps'
import { Table } from '../../src/main/table'
import { armedOptions, heldLoadout, loadoutFor, loadoutsOf, weaponIn, type Armed } from '../../src/shared/loadouts'
import type { CreatureArt } from '../../src/shared/tokenArt'
import { SYSTEMS, tempCampaign } from './helpers'

// Sprites that follow the weapon in hand.

describe('loadouts of a sheet', () => {
  it('reads weapons by their own name, then the brackets, and leaves claws and spells alone', () => {
    const names: [string, string | undefined][] = [
      ['Crow (+2 longsword)', 'longsword'],
      ['Rimebrand (greatsword)', 'rimebrand'],
      ['Sword-cane (rapier)', 'rapier'],
      ['Hooked gutting knife (sickle)', 'sickle'],
      ['Answer (+1 hammer)', 'warhammer'],
      ['Light Crossbow', 'crossbow'],
      ['Claws', undefined],
      ['Unarmed Strike', undefined],
      ['Fire Bolt', undefined]
    ]
    expect(names.map(([n]) => [n, weaponIn(n)])).toEqual(names)
  })

  it('makes one for each weapon, keeps the drawn hands for the usual one, and follows his corrections', () => {
    const s: Armed = {
      actions: [
        { id: 'glaive', name: 'Glaive +1', attack: 7 },
        { id: 'mace', name: 'Mace', attack: 5 },
        { id: 'javelin', name: 'Javelin', attack: 5 },
        { id: 'sold', name: 'Rapier', attack: 5 },
        { id: 'fist', name: 'Unarmed Strike', attack: 5 }
      ],
      inventory: [
        { id: 'a', name: 'Glaive +1', qty: 1 },
        { id: 'b', name: 'Mace', qty: 1 },
        { id: 'c', name: 'Longbow', qty: 1 },
        { id: 'd', name: 'Shield', qty: 1, equipped: true }
      ],
      resources: [{ name: 'Javelins', max: 5 }]
    }
    const base = { weapon: 'glaive', shield: 'none', offhand: 'none', back: 'auto', lit: true }
    const all = loadoutsOf(s, base)
    expect(all.map((l) => [l.id, !!l.usual, !!l.gone])).toEqual([['glaive', true, false], ['mace', false, false], ['javelin', false, false], ['rapier', false, true], ['longbow', false, false], ['weapons-away', false, false]])
    expect(armedOptions(s, base)).toMatchObject({ weapon: 'glaive', lit: true })
    expect(armedOptions(s, base, 'mace')).toMatchObject({ weapon: 'mace', shield: 'round', back: 'quiver', lit: false })
    expect(armedOptions(s, base, 'weapons-away')).toMatchObject({ weapon: 'none', shieldOn: 'back' })
    // The usual one corrected is still what they hold; one of his own answers to its weapon's attacks once in hand.
    s.loadouts = [{ id: 'glaive', name: 'Old glaive', weapon: 'halberd' }, { id: 'own-1', name: 'Mace and dagger', weapon: 'mace', offhand: 'dagger', from: 'mace' }]
    expect(armedOptions(s, base)).toMatchObject({ weapon: 'halberd' })
    const mine = loadoutsOf(s, base)
    expect(loadoutFor(mine, heldLoadout(mine, 'own-1'), { id: 'mace', name: 'Mace' })?.id).toBe('own-1')
    expect(loadoutFor(mine, heldLoadout(mine, 'glaive'), { id: 'mace', name: 'Mace' })?.id).toBe('mace')
    expect(armedOptions(s, base, 'own-1')).toMatchObject({ weapon: 'mace', offhand: 'dagger', shield: 'none' })
  })
})

describe('at the table', () => {
  let table: Table
  let server: RunningMcpServer
  let client: Client
  let cleanup: () => Promise<void>
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

  beforeEach(async () => {
    const camp = await tempCampaign()
    cleanup = camp.cleanup
    table = await Table.open(camp.dir, { rng: seededRng(11), systemsDir: SYSTEMS })
    server = await startMcpServer({ table: () => table, renderArt: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 'test', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers: { Authorization: `Bearer ${server.token}` } } }))
    await call('make_creature_sprite', { sheet: 'mira', template: 'person', preset: 'leather', options: { weapon: 'longbow' } })
    await call('make_creature_sprite', { sheet: 'hero', template: 'person', preset: 'leather', options: { weapon: 'longbow' } })
    await table.scenes.updateToken('mira', (t) => ({ ...t, cell: 'E5' }))
    await table.scenes.updateToken('hero', (t) => ({ ...t, cell: 'E7' }))
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, cell: 'E6', hidden: false }))
  })
  afterEach(async () => {
    await client.close()
    await server.close()
    await table.close()
    await cleanup()
  })

  const call = async (name: string, args: Record<string, unknown>): Promise<string> => {
    const r = await client.callTool({ name, arguments: args })
    const text = (r.content as { text?: string }[]).map((c) => c.text ?? '').join('\n')
    if (r.isError) throw new Error(text)
    return text
  }
  const play = (s: Step): Promise<string> => {
    if (!isMultiStep(s)) throw new Error('not a step of several throws')
    return table.stage.section(() => runMultiStep(table, s))
  }
  const shown = (id: string): unknown => {
    const v = table.view()
    const a = v.art[v.scene!.tokens.find((t) => t.id === id)!.art!] as CreatureArt
    return a.options?.weapon
  }
  const row = (id: string): string[] => table.sheetsView().sheets.find((s) => s.id === id)!.loadouts!.map((l) => `${l.name}${l.held ? '*' : ''}`)
  const told = (): string => table.events.undelivered().map((e) => e.text).join('\n')

  it('the GM’s attack draws the weapon first, a throw only borrows it, and an enemy draws its own', async () => {
    const sword = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Shortsword', hit: false } as Step
    expect(shown('mira')).toBe('longbow')
    expect(await play(sword)).toMatch(/Mira switched to Shortsword \(from Longbow\)/)
    expect(shown('mira')).toBe('shortsword')
    expect(row('mira')).toEqual(['Shortsword*', 'Longbow', 'Weapons away'])
    expect(await play(sword)).not.toMatch(/switched/)

    // A javelin is in hand for the throw, then the sword again.
    await table.sheets.update('mira', (s) => ({ ...s, actions: [...s.actions, { id: 'javelin', name: 'Javelin', kind: 'ranged', attack: 4, damage: '1d6+2', damageType: 'piercing', range: '30/120 ft.' }] }) as never)
    const seen = new Set<unknown>()
    const look = (): void => void seen.add(shown('mira'))
    table.on('change', look)
    await play({ ...sword, weapon: 'Javelin', ranged: true } as Step)
    table.off('change', look)
    expect([...seen]).toContain('javelin')
    expect(shown('mira')).toBe('shortsword')
    expect(table.sheets.find('mira')!.loadout).toBe('shortsword')

    // Someone without a sheet of their own keeps it on the token.
    await call('make_creature_sprite', { id: 'thug', template: 'person', preset: 'leather', options: { weapon: 'club' }, token: 'bandit-1' })
    await play({ type: 'attack', attacker: 'bandit-1', target: 'mira', weapon: 'Light Crossbow', damage: '1d8 piercing', attack_bonus: 3, hit: false } as Step)
    expect(shown('bandit-1')).toBe('crossbow')
    expect(await call('update_token', { token: 'bandit-1', in_hand: 'none' })).toMatch(/In hand now: nothing/)
    expect(shown('bandit-1')).toBe('none')
    expect(JSON.stringify(table.view().scene)).not.toMatch(/inHand/)
    // The companion's hands from the GM; a new sprite with its own weapon starts afresh.
    await call('update_token', { token: 'mira', in_hand: 'longbow' })
    expect(shown('mira')).toBe('longbow')
    await call('update_token', { token: 'mira', in_hand: 'shortsword' })
    await call('make_creature_sprite', { sheet: 'mira', options: { weapon: 'longbow' } })
    expect(shown('mira')).toBe('longbow')
  })

  it('his own roll draws it too, a click swaps it, he can add and correct, and what is sold leaves the hand', async () => {
    expect(await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'scimitar' } })).toMatchObject({ ok: true })
    await expect.poll(() => shown('hero')).toBe('scimitar')
    await expect.poll(told).toMatch(/Hero now holds Scimitar \(before: Longbow\)/)

    await table.playerLoadout('hero', { hold: 'shortsword' })
    expect(shown('hero')).toBe('shortsword')
    await table.undoSheet()
    expect(shown('hero')).toBe('scimitar')
    await expect(table.playerLoadout('mira', { hold: 'shortsword' })).rejects.toThrow(/GM decides/)

    await table.playerLoadout('hero', { save: { id: 'own-1', name: 'Two blades', weapon: 'scimitar', offhand: 'shortsword', from: 'scimitar' } })
    await table.playerLoadout('hero', { hold: 'own-1' })
    await table.playerLoadout('hero', { remove: 'shortsword' })
    const list = table.sheetsView().sheets.find((s) => s.id === 'hero')!.loadouts!
    expect(list.find((l) => l.held)).toMatchObject({ name: 'Two blades', art: { options: { weapon: 'scimitar', offhand: 'shortsword' } } })
    expect(list.find((l) => l.id === 'shortsword')?.hidden).toBe(true)
    await table.playerLoadout('hero', { remove: 'own-1' })
    expect(shown('hero')).toBe('longbow')

    await table.playerLoadout('hero', { hold: 'scimitar' })
    const blade = table.sheets.find('hero')!.inventory.find((i) => /scimitar/i.test(i.name))!
    await playerSheetAction(table, 'hero', { type: 'list', list: 'inventory', op: 'remove', id: blade.id })
    expect(shown('hero')).toBe('none')
    await table.undoSheet()
    expect(shown('hero')).toBe('scimitar')
  })
})

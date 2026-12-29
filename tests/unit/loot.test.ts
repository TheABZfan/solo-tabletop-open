import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import { carryCapacity, carriedWeight, parsePounds, splitCoins, weightFor, weightsFromRules, STASH_ID } from '../../src/shared/loot'
import { playerAskFor, playerMoveLoot, playerSplitCoins, playerStashEdit, playerStudy, playerTakeAll, gmGive } from '../../src/main/tableLoot'
import { setCampaignOption } from '../../src/main/campaignOptions'
import { playerSheetAction } from '../../src/main/sheetActions'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { SYSTEMS, makeLibrary, tempCampaign } from './helpers'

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

describe('loot maths', () => {
  it('splits each coin type evenly; what does not divide is left over; reads weights from SRD tables and entries', () => {
    // splits each coin type evenly; what does not divide is left over
    expect(splitCoins({ gp: 34, sp: 10, cp: 2 }, 3)).toEqual({ share: { gp: 11, sp: 3 }, leftover: { gp: 1, sp: 1, cp: 2 } })
    expect(splitCoins({ gp: 4 }, 2)).toEqual({ share: { gp: 2 }, leftover: {} })
    expect(splitCoins({ gp: 1 }, 3)).toEqual({ share: {}, leftover: { gp: 1 } })

    // reads weights from SRD tables and entries
    {
      expect(parsePounds('8 lb.')).toBe(8)
      expect(parsePounds('1/2 lb.')).toBe(0.5)
      expect(parsePounds('1½ lb.')).toBe(1.5)
      expect(parsePounds('—')).toBeNull()
      expect(parsePounds('Varies')).toBeNull()
      const md = [
        '| Name | Damage | Properties | Mastery | Weight | Cost |',
        '|---|---|---|---|---|---|',
        '| **Simple Melee Weapons** |  |  |  |  |  |',
        '| Dagger | 1d4 Piercing | Finesse | Nick | 1 lb. | 2 GP |',
        '| Longsword | 1d8 Slashing | Versatile | Sap | 3 lb. | 15 GP |',
        '',
        '| Item | Weight | Cost |',
        '|---|---|---|',
        '| Rope | 5 lb. | 1 GP |',
        '| Antitoxin | — | 50 GP |',
        '',
        "## Alchemist’s Supplies (50 GP)",
        '- **Weight:** 8 lb.'
      ].join('\n')
      const w = weightsFromRules(md)
      expect(weightFor(w, 'Longsword')).toBe(3)
      expect(weightFor(w, 'Daggers')).toBe(1)
      expect(weightFor(w, 'rope')).toBe(5)
      expect(weightFor(w, "Alchemist's Supplies")).toBe(8)
      expect(weightFor(w, 'Antitoxin')).toBeUndefined()
    }
  })
})

describe('loot on the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let win: ReturnType<typeof fakeWindow>

  const play = async (step: Record<string, unknown>): Promise<string> => {
    const s = StepSchema.parse(step) as Step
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
  const mira = () => table.sheets.find('mira')!

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    win = fakeWindow()
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 } })
    win.attach(table)
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  const SACK = {
    type: 'loot',
    name: "Bandit's sack",
    cell: 'J11',
    items: [
      { name: 'Longsword', qty: 1, weight: 3 },
      { name: 'Arrows', qty: 12, ammo: 'Arrows', weight: 0.05 },
      { name: 'Potion of Healing', qty: 2, weight: 0.5 },
      { name: 'Faintly glowing silver ring', notes: 'Cold to the touch.', secret: { name: 'Ring of Protection', notes: '+1 AC and saves.', attunement: true, value: '3500 gp' } },
      { name: 'Love letter', hidden: true }
    ],
    coins: { gp: 34, sp: 10 }
  }

  it('the GM puts a sack down as a step; the window sees it without hidden items or secrets', async () => {
    const r = await play(SACK)
    expect(r).toContain('Put down loot "Bandit\'s sack" (id bandit-s-sack) at J11')
    expect(r).toContain('[unidentified: Ring of Protection]')
    expect(win.shown.some((c) => c.kind === 'loot')).toBe(true)
    const v = table.view().loot
    expect(v.piles).toHaveLength(1)
    const pile = v.piles[0]
    expect(pile.place).toEqual({ scene: 'tavern', cell: 'J11' })
    expect(pile.items.map((i) => i.name)).toEqual(['Longsword', 'Arrows', 'Potion of Healing', 'Faintly glowing silver ring'])
    expect(pile.items[3].unidentified).toBe(true)
    expect(JSON.stringify(table.view())).not.toContain('Ring of Protection')
    expect(JSON.stringify(table.view())).not.toContain('Love letter')
    expect(pile.coins).toEqual({ gp: 34, sp: 10 })
    expect(table.describe()).toContain('Ring of Protection')
    expect(lines().some((l) => l.startsWith("Bandit's sack: Longsword"))).toBe(true)
    // Adding to the same pile joins stacks.
    await play({ type: 'loot', name: "Bandit's sack", id: 'bandit-s-sack', items: [{ name: 'Arrows', qty: 3, ammo: 'Arrows', weight: 0.05 }] })
    expect(table.view().loot.piles[0].items.find((i) => i.name === 'Arrows')!.qty).toBe(15)
    // A pile must say where it is; a pile and a card are not both allowed.
    await expect(play({ type: 'loot', name: 'Floating gold' })).rejects.toThrow(/Say where the loot is/)
    await expect(play({ type: 'loot', name: 'X', card: 'lantern-row', cell: 'A1' })).rejects.toThrow(/not both/)
  })

  it('The player takes, gives to a companion and stashes; every move reaches the GM; Undo puts it back', async () => {
    await play(SACK)
    const pid = 'bandit-s-sack'
    const arrowsBefore = hero().resources.find((r) => r.id === 'arrows')!.current
    let r = await playerMoveLoot(table, { from: { pile: pid }, to: { sheet: 'hero' }, items: [{ id: 'longsword' }, { id: 'arrows', qty: 10 }] })
    expect(r.text).toBe("The player takes Longsword and 10 × Arrows from Bandit's sack (Arrows: 30).")
    expect(hero().inventory.find((i) => i.name === 'Longsword')).toMatchObject({ qty: 1, weight: 3 })
    expect(hero().resources.find((x) => x.id === 'arrows')!.current).toBe(arrowsBefore + 10)
    expect(table.view().loot.piles[0].items.find((i) => i.id === 'arrows')!.qty).toBe(2)
    // Give a potion to Mira (companion sheets are otherwise read-only).
    r = await playerMoveLoot(table, { from: { pile: pid }, to: { sheet: 'mira' }, items: [{ id: 'potion-of-healing', qty: 1 }] })
    expect(r.text).toBe("The player gives Mira Potion of Healing from Bandit's sack.")
    expect(mira().inventory.find((i) => i.name === 'Potion of Healing')!.qty).toBe(1)
    // From his own sheet into the stash.
    r = await playerMoveLoot(table, { from: { sheet: 'hero' }, to: { pile: STASH_ID }, items: [{ id: 'scimitar-item' }] })
    expect(r.text).toBe('The player puts Scimitar in the party stash.')
    expect(table.view().loot.stash.items.map((i) => i.name)).toEqual(['Scimitar'])
    expect(hero().inventory.find((i) => i.name === 'Scimitar')).toBeUndefined()
    const ev = await events()
    expect(ev).toContain("The player takes Longsword and 10 × Arrows from Bandit's sack (Arrows: 30).")
    expect(ev).toContain('The player puts Scimitar in the party stash.')
    // Undo, newest first.
    await table.undoSheet()
    expect(hero().inventory.find((i) => i.name === 'Scimitar')).toBeDefined()
    expect(table.view().loot.stash.items).toEqual([])
    await table.undoSheet()
    expect(mira().inventory.find((i) => i.name === 'Potion of Healing')).toBeUndefined()
    await table.undoSheet()
    expect(hero().inventory.find((i) => i.name === 'Longsword')).toBeUndefined()
    expect(hero().resources.find((x) => x.id === 'arrows')!.current).toBe(arrowsBefore)
    const items = table.view().loot.piles[0].items
    expect(items.find((i) => i.id === 'arrows')!.qty).toBe(12)
    expect(items.find((i) => i.id === 'longsword')!.qty).toBe(1)
    expect(items.find((i) => i.id === 'potion-of-healing')!.qty).toBe(2)
  })

  it('refuses taking from companions, hidden items, too many, and piles out of reach', async () => {
    await play(SACK)
    const pid = 'bandit-s-sack'
    await expect(playerMoveLoot(table, { from: { sheet: 'mira' }, to: { sheet: 'hero' }, items: [{ id: 'leather-armor' }] })).rejects.toThrow("You can't take things from Mira. Ask for it instead.")
    await expect(playerMoveLoot(table, { from: { pile: pid }, to: { sheet: 'hero' }, items: [{ id: 'love-letter' }] })).rejects.toThrow(/has no "love-letter"/)
    await expect(playerMoveLoot(table, { from: { pile: pid }, to: { sheet: 'hero' }, items: [{ id: 'arrows', qty: 13 }] })).rejects.toThrow('only 12 × Arrows')
    await expect(playerMoveLoot(table, { from: { pile: pid }, to: { sheet: 'bandit-captain' }, items: [{ id: 'arrows' }] })).rejects.toThrow(/a companion or the party stash/)
    await expect(playerMoveLoot(table, { from: { pile: pid }, to: { pile: pid }, items: [{ id: 'arrows' }] })).rejects.toThrow()
    // A pile on a card that is not on show is out of reach.
    await play({ type: 'loot', name: 'Counter coins', card: 'lantern-row', coins: { cp: 5 } })
    await expect(playerTakeAll(table, 'counter-coins', { sheet: 'hero' })).rejects.toThrow("That isn't within reach any more.")
    expect(table.view().loot.piles.map((p) => p.id)).toEqual([pid])
    await play({ type: 'view', view: 'card', id: 'lantern-row' })
    expect(table.view().loot.piles.map((p) => p.id)).toContain('counter-coins')
    await playerTakeAll(table, 'counter-coins', { sheet: 'hero' })
    expect(hero().values.cp).toBe(5)
    // Emptied piles disappear.
    expect(table.view().loot.piles.map((p) => p.id)).not.toContain('counter-coins')
    // The window can't write an item's secret.
    const ok = await playerSheetAction(table, 'hero', { type: 'list', list: 'inventory', op: 'add', item: { name: 'Fake', secret: { name: 'Vorpal Sword' } } })
    expect(ok.ok).toBe(true)
    expect(hero().inventory.find((i) => i.name === 'Fake')!.secret).toBeUndefined()
  })

  it('splits coins between the player and companions, leftovers to the stash, and Undo takes it all back', async () => {
    await play(SACK)
    const gp = Number(hero().values.gp)
    const r = await playerSplitCoins(table, 'bandit-s-sack', ['hero', 'mira'])
    expect(r.text).toBe("The player splits 34 gp, 10 sp from Bandit's sack 2 ways (Hero, Mira): 17 gp, 5 sp each.")
    expect(hero().values.gp).toBe(gp + 17)
    expect(mira().values.gp).toBe(17)
    expect(table.view().loot.piles[0].coins).toEqual({})
    await playerSplitCoins(table, 'bandit-s-sack', ['hero', 'mira']).catch((e) => expect(String(e)).toMatch(/no coins/))
    await table.undoSheet()
    expect(hero().values.gp).toBe(gp)
    expect(mira().values.gp ?? 0).toBe(0)
    expect(table.view().loot.piles[0].coins).toEqual({ gp: 34, sp: 10 })
    await play({ type: 'loot', name: 'Purse', cell: 'K11', coins: { gp: 7 } })
    const r3 = await playerSplitCoins(table, 'purse', ['hero', 'mira'])
    expect(r3.text).toContain('3 gp each; 1 gp left over went to the party stash')
    expect(table.view().loot.stash.coins).toEqual({ gp: 1 })
  })

  it('unidentified items keep their secret on the sheet until the GM identifies them', async () => {
    await play(SACK)
    await playerMoveLoot(table, { from: { pile: 'bandit-s-sack' }, to: { sheet: 'hero' }, items: [{ id: 'faintly-glowing-silver-ring' }] })
    const ring = hero().inventory.find((i) => i.name === 'Faintly glowing silver ring')!
    expect(ring.secret?.name).toBe('Ring of Protection')
    const view = table.sheetsView().sheets.find((s) => s.id === 'hero')!
    const iv = view.inventory.find((i) => i.id === ring.id)!
    expect(iv.unidentified).toBe(true)
    expect(JSON.stringify(view)).not.toContain('Ring of Protection')
    const s = await playerStudy(table, ring.id, 'rest')
    expect(s.text).toContain('study')
    expect((await events()).some((e) => e.includes('spends a short rest studying the Faintly glowing silver ring') && e.includes('really Ring of Protection'))).toBe(true)
    // A part first, then all of it.
    await play({ type: 'identify', where: 'hero', item: ring.id, name: 'Ring of ... (needs attunement)' })
    expect(hero().inventory.find((i) => i.id === ring.id)!.name).toBe('Ring of ... (needs attunement)')
    expect(hero().inventory.find((i) => i.id === ring.id)!.secret).toBeDefined()
    const out = await play({ type: 'identify', where: 'hero', item: ring.id })
    expect(out).toContain('→ Ring of Protection')
    const after = hero().inventory.find((i) => i.id === ring.id)!
    expect(after).toMatchObject({ name: 'Ring of Protection', notes: '+1 AC and saves.', value: '3500 gp' })
    expect(after.secret).toBeUndefined()
    expect(win.shown.some((c) => c.kind === 'sheet' && c.text.includes('is Ring of Protection'))).toBe(true)
    await expect(play({ type: 'identify', where: 'hero', item: ring.id })).rejects.toThrow("isn't unidentified")
  })

  it('Ask for it tells the GM, and the GM hands things over with give_item', async () => {
    await playerAskFor(table, 'mira', 'shortsword-item')
    expect((await events()).some((e) => e.startsWith('The player asks Mira for the Shortsword.'))).toBe(true)
    await expect(playerAskFor(table, 'hero', 'scimitar-item')).rejects.toThrow('Ask a companion.')
    const txt = await gmGive(table, { from: 'mira', to: 'hero', items: [{ id: 'shortsword' }] })
    expect(txt).toBe('Moved Shortsword from Mira to Hero.')
    expect(hero().inventory.filter((i) => i.name === 'Shortsword')[0].qty).toBe(2)
  })

  it('the stash can be edited by hand; carrying weight shows only when the campaign tracks it', async () => {
    await playerStashEdit(table, { op: 'add', name: 'Tent', qty: 1, weight: 20 })
    expect(table.view().loot.stash.items[0]).toMatchObject({ name: 'Tent', weight: 20 })
    await playerStashEdit(table, { op: 'qty', id: 'tent', qty: 2 })
    expect(table.view().loot.stash.weight).toBe(40)
    expect(table.sheetsView().sheets[0].carrying).toBeUndefined()
    expect(table.view().loot.encumbrance).toBe(false)
    await setCampaignOption(table, 'encumbrance', true)
    const camp = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))
    expect(camp.options).toEqual({ encumbrance: true })
    const c = table.sheetsView().sheets.find((s) => s.id === 'hero')!.carrying!
    expect(c.capacity).toBe(180)
    // Items 13+2+2+3+1+55+2×0.5 = 77, plus 21 gp at 50 to the pound.
    expect(c.carried).toBe(77.4)
    expect(c.over).toBe(false)
    // A view change rewrites campaign.json; the option survives.
    await play({ type: 'view', view: 'card', id: 'lantern-row' })
    expect(JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8')).options).toEqual({ encumbrance: true })
    // Going over capacity is told to the GM once.
    await play({ type: 'loot', name: 'Anvil pile', card: 'lantern-row', items: [{ name: 'Anvil', weight: 150 }] })
    const r = await playerMoveLoot(table, { from: { pile: 'anvil-pile' }, to: { sheet: 'hero' }, items: [{ id: 'anvil' }] })
    expect(r.text).toBe('The player takes Anvil from Anvil pile.')
    expect((await events()).some((e) => e.includes('Hero is now over carrying capacity (227.4/180 lb).'))).toBe(true)
    expect(table.sheetsView().sheets.find((s) => s.id === 'hero')!.carrying!.over).toBe(true)
    await expect(setCampaignOption(table, 'nonsense', true)).rejects.toThrow(/no campaign option/)
  })

  it('capacity follows size and Strength', () => {
    const sys = table.sheets.system
    expect(carryCapacity({ values: { str: 10 }, overrides: {} }, sys)).toBe(150)
    expect(carryCapacity({ values: { str: 10, size: 'Large' }, overrides: {} }, sys)).toBe(300)
    expect(carryCapacity({ values: { str: 8, size: 'Tiny' }, overrides: {} }, sys)).toBe(60)
    expect(carriedWeight({ inventory: [], values: { gp: 100, sp: 50 } }, sys)).toBe(3)
  })
})

describe('the loot tools through a real client', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    // A tiny SRD equipment page so weights fill in.
    const rules = await makeLibrary(path.join(dir, '..'))
    await mkdir(path.join(rules, 'srd', 'equipment'), { recursive: true })
    await writeFile(path.join(rules, 'srd', 'equipment', 'weapons.md'), '| Name | Weight | Cost |\n|---|---|---|\n| Longsword | 3 lb. | 15 GP |\n')
    const { RulesLibrary } = await import('../../src/main/rules')
    const lib = (await RulesLibrary.open(rules))!
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { gapMs: 0 }, itemWeights: () => lib.itemWeights() })
    mcp = await startMcpServer({ table: () => table, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
    await table.close()
    await cleanup()
  })
  const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> => {
    const r = await client.callTool({ name, arguments: args })
    const c = r.content as { type: string; text?: string }[]
    return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError }
  }

  it('place_loot, get_loot, update_loot, give_item and identify_item', async () => {
    let r = await call('place_loot', { name: 'Old chest', cell: 'C3', items: [{ name: 'Longsword' }, { name: 'Gem', value: '50 gp', hidden: true }], coins: { gp: 5 } })
    if (r.isError) console.log(r.text)
    expect(r.isError).toBe(false)
    expect(table.view().loot.piles[0].items).toEqual([{ id: 'longsword', name: 'Longsword', qty: 1, weight: 3 }])
    r = await call('get_loot', {})
    expect(r.text).toContain('Old chest (loot old-chest at C3 on scene tavern): Longsword, Gem [hidden], 5 gp')
    expect(r.text).toContain('Party stash (loot party-stash)')
    r = await call('update_loot', { id: 'old-chest', reveal_items: ['gem'] })
    expect(r.text).toContain('revealed gem')
    expect(table.view().loot.piles[0].items.map((i) => i.name)).toEqual(['Longsword', 'Gem'])
    r = await call('give_item', { from: 'old-chest', to: 'mira', items: [{ id: 'gem' }], coins: 'all' })
    expect(r.text).toBe('Moved Gem and 5 gp from Old chest to Mira.')
    expect(table.sheets.find('mira')!.values.gp).toBe(5)
    r = await call('place_loot', { name: 'Odd ring', card: 'lantern-row', items: [{ name: 'Plain ring', secret: { name: 'Ring of Warmth' } }] })
    r = await call('identify_item', { where: 'odd-ring', item: 'plain-ring' })
    expect(r.text).toContain('Identified: Plain ring → Ring of Warmth.')
    r = await call('update_loot', { id: 'old-chest', remove: true })
    expect(r.text).toContain('Removed')
    r = await call('get_table_state', {})
    expect(r.text).toContain('carrying weight is off')
    r = await call('play_sequence', { steps: [{ type: 'loot', name: 'Seq sack', cell: 'D4', coins: { sp: 3 } }] })
    expect(r.isError).toBe(false)
    expect(table.view().loot.piles.map((p) => p.id)).toContain('seq-sack')
  })
})

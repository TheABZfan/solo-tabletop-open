import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { encounterCheck, gmDrawEncounter, gmStoryFoe, HISTORY_FILE } from '../../src/main/encounters'
import type { RulesLibrary } from '../../src/main/rules'
import { SYSTEMS, tempCampaign } from './helpers'

const mm = (name: string, cr: string, rest: string, habitat: string) => ({ name, kind: 'monster', book: 'MM', pdfPage: 10, pdfPages: '10-10', summary: `CR ${cr} · ${rest} · AC 13 · HP 20 · Habitat: ${habitat}` })

const ENTRIES = [
  mm('Wolf', '1/4', 'Medium Beast', 'Forest, Grassland, Hill'),
  mm('Dire Wolf', '1', 'Large Beast', 'Forest, Hill'),
  mm('Brown Bear', '1', 'Large Beast', 'Forest, Hill'),
  mm('Owlbear', '3', 'Large Monstrosity', 'Forest'),
  mm('Dryad', '1', 'Medium Fey', 'Forest'),
  mm('Goblin Warrior', '1/4', 'Small Fey (Goblinoid)', 'Forest, Hill'),
  mm('Goblin Boss', '1', 'Small Fey (Goblinoid)', 'Forest, Hill'),
  mm('Bandit', '1/8', 'Medium Humanoid', 'Any'),
  mm('Bandit Captain', '2', 'Medium Humanoid', 'Any'),
  mm('Ghoul', '1', 'Medium Undead', 'Any'),
  mm('Yeti', '3', 'Large Monstrosity', 'Arctic, Mountain'),
  mm('Green Hag', '3', 'Medium Fey', 'Forest, Swamp'),
  mm('Troll', '5', 'Large Giant', 'Forest, Hill, Mountain'),
  mm('Ettin', '4', 'Large Giant', 'Hill, Mountain')
]

let root: string
let cleanup: () => Promise<void>
let table: Table
let rules: RulesLibrary

beforeEach(async () => {
  const c = await tempCampaign()
  cleanup = c.cleanup
  root = path.dirname(c.dir)
  const lib = path.join(root, 'Rules')
  await mkdir(path.join(lib, 'index'), { recursive: true })
  await writeFile(path.join(lib, 'index', 'entries.jsonl'), ENTRIES.map((e) => JSON.stringify(e)).join('\n') + '\n')
  rules = { root: lib } as unknown as RulesLibrary
  await mkdir(path.join(c.dir, 'logs'), { recursive: true })
  const log = [1, 2, 3].map((d) => JSON.stringify({ time: `2026-11-0${d}T10:00:00.000Z`, kind: 'hp', text: 'Yeti 1 takes 9 damage' }))
  await writeFile(path.join(c.dir, 'logs', 'table-log.jsonl'), log.join('\n') + '\n')
  table = await Table.open(c.dir, { systemsDir: SYSTEMS })
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

const history = async () => JSON.parse(await readFile(path.join(table.dir, HISTORY_FILE), 'utf8'))

describe('draw_encounter', () => {
  it('draws from the library, seeds the history from the log and keeps over-used families out', async () => {
    const out = await gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3], difficulty: 'moderate' })
    expect(out).toMatch(/^Encounter drawn \(forest; moderate for 3 characters/)
    expect(out).toMatch(/Read it: MM p\.10/)
    expect(out).toMatch(/add_token with monster:/)
    const h = await history()
    expect(h.seeded).toBeTruthy()
    expect(h.cooled.yeti).toBeGreaterThan(0)
    expect(h.draws).toHaveLength(1)
  })

  it('allows one reroll with a reason', async () => {
    await gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3] })
    await expect(gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3], reroll: '' })).rejects.toThrow(/why/i)
    const again = await gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3], reroll: 'the bridge is out' })
    expect(again).toMatch(/Rerolled: the bridge is out/)
    await expect(gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3], reroll: 'again' })).rejects.toThrow(/already rerolled/)
    expect((await history()).draws).toHaveLength(1)
  })

  it('gives boss candidates and needs a rules library', async () => {
    const out = await gmDrawEncounter(table, rules, { terrain: 'forest, hills', party_levels: [3, 3, 3], purpose: 'boss' })
    expect(out).toMatch(/^Boss candidates/)
    await expect(gmDrawEncounter(table, null, { terrain: 'forest', party_levels: [3] })).rejects.toThrow(/rules library/)
  })
})

describe('the add_token check', () => {
  it('reminds once for an undrawn enemy creature, never for story foes, allies or drawn ones', async () => {
    const note = await encounterCheck(table, rules, { name: 'Owlbear 1', monster: 'Owlbear', side: 'enemy' })
    expect(note).toMatch(/Owlbear was not drawn/)
    expect(await encounterCheck(table, rules, { name: 'Owlbear 2', monster: 'Owlbear', side: 'enemy' })).toBe('')
    expect(await encounterCheck(table, rules, { name: 'Wolf', monster: 'Wolf', side: 'ally' })).toBe('')
    expect(await encounterCheck(table, rules, { name: 'Ettin', monster: 'Ettin', side: 'enemy', story: 'the bridge toll keeper' })).toBe('')
    await gmStoryFoe(table, rules, { name: 'Troll', reason: 'the Mossback clan' })
    expect(await encounterCheck(table, rules, { name: 'Troll 3', monster: 'Troll', side: 'enemy' })).toBe('')
    const h = await history()
    expect(h.storyFoes.map((f: { family: string }) => f.family)).toEqual(['troll'])
    expect(await encounterCheck(table, rules, { name: 'Mysterious stranger', side: 'enemy' })).toBe('')
  })
})

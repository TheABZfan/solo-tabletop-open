import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { gmDrawEncounter } from '../../src/main/encounters'
import { foePlacedReport, partyReport, partySheets, presentSheets } from '../../src/main/partyReport'
import type { RulesLibrary } from '../../src/main/rules'
import { SheetSchema, type Sheet } from '../../src/shared/sheet'
import { SYSTEMS, tempCampaign } from './helpers'

const sheet = (id: string, name: string, kind: string, subtitle: string, hp: number, max: number, slots?: [number, number]) =>
  SheetSchema.parse({
    schemaVersion: 1, id, name, kind, subtitle, values: { level: 3 }, hp: { current: hp, max, temp: 0 },
    resources: slots ? [{ id: 'slot-1', name: 'Level 1 slots', kind: 'slot', level: 1, current: slots[0], max: slots[1], reset: 'long' }] : []
  }) as Sheet

// Several kinds and strengths, so there is always something for one character or two.
const FOES = [['Wolf', '1/4'], ['Boar', '1/4'], ['Ghoul', '1'], ['Dryad', '1'], ['Harpy', '1'], ['Ogre', '2'], ['Ettercap', '2'], ['Wererat', '2']].map(([name, cr]) => ({ name, kind: 'monster', book: 'MM', pdfPage: 10, pdfPages: '10-10', summary: `CR ${cr} · Medium Beast · AC 13 · HP 11 · Habitat: Forest` }))

let cleanup: () => Promise<void>
let table: Table
let rules: RulesLibrary

beforeEach(async () => {
  const c = await tempCampaign()
  cleanup = c.cleanup
  const lib = path.join(path.dirname(c.dir), 'Rules')
  await mkdir(path.join(lib, 'index'), { recursive: true })
  await writeFile(path.join(lib, 'index', 'entries.jsonl'), FOES.map((f) => JSON.stringify(f)).join('\n') + '\n')
  rules = { root: lib } as unknown as RulesLibrary
  await mkdir(path.join(c.dir, 'logs'), { recursive: true })
  const log = ['It is now Thursday (day 4), day.', 'Rook finishes a long rest: Level 1 slots back to 3.', 'Time passes. It is now Thursday (day 4), night.']
  await writeFile(path.join(c.dir, 'logs', 'table-log.jsonl'), log.map((text) => JSON.stringify({ time: '2026-12-01T10:00:00.000Z', kind: 'sheet', text })).join('\n') + '\n')
  table = await Table.open(c.dir, { systemsDir: SYSTEMS })
  const list = [
    sheet('pc', 'Rook Vane', 'pc', 'Level 3 Summoner', 12, 24, [1, 3]),
    sheet('iron', 'Iron', 'companion', 'Level 3 Humanoid Eidolon', 27, 27),
    sheet('asha', 'Asha Reed', 'companion', 'Level 3 Ranger', 28, 28, [3, 3])
  ]
  table.sheets.list = () => list
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('who is there before a fight', () => {
  it('draw_encounter asks who is there, and sizes the fight to them without the eidolon', async () => {
    await expect(gmDrawEncounter(table, rules, { terrain: 'forest' })).rejects.toThrow(/present: \["Iron", "Asha Reed"\]/)
    await expect(gmDrawEncounter(table, rules, { terrain: 'forest', present: ['Nobody'] })).rejects.toThrow(/not in the party/)
    const alone = await gmDrawEncounter(table, rules, { terrain: 'forest', present: ['Iron'], difficulty: 'moderate' })
    expect(alone).toMatch(/for 1 characters of level 3:/)
    expect(alone).toMatch(/Rook Vane is ALONE/)
    expect(alone).toMatch(/Not there: Asha Reed/)
    const both = await gmDrawEncounter(table, rules, { terrain: 'forest', present: ['iron', 'asha'], difficulty: 'moderate' })
    expect(both).toMatch(/for 2 characters of level 3, 3:/)
    expect(both).not.toMatch(/ALONE/)
  })

  it('says what they have left, when they last rested and how hard a hit may land', async () => {
    const out = await partyReport(table, presentSheets(table, []), true)
    expect(out).toMatch(/Rook Vane: HP 12\/24; Level 1 slots 1\/3\. LOW: hurt and nearly out of spells/)
    expect(out).toMatch(/keep an average hit under 12/)
    const rested = await partyReport(table, partySheets(table).map((s) => (s.id === 'pc' ? { ...s, name: 'Rook' } : s)), false)
    expect(rested).toMatch(/Last long rest: Thursday \(day 4\), day; it is now Thursday \(day 4\), night\./)
  })

  it('comes once with the first foe on a map, not with friends', async () => {
    expect(await foePlacedReport(table, { side: 'ally', monster: 'Wolf' })).toBe('')
    expect(await foePlacedReport(table, { side: 'enemy' })).toMatch(/THE PARTY RIGHT NOW/)
    expect(await foePlacedReport(table, { side: 'enemy' })).toBe('')
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { RulesLibrary } from '../../src/main/rules'
import { levelUpView, loadClasses, playerLevelUp, previewLevelUp, rollLevelUpHp, writeClassFile } from '../../src/main/levelUpService'
import { featAbilities } from '../../src/shared/classes'
import { RULES_FIXTURE, SYSTEMS, tempCampaign } from './helpers'

let dir: string
let cleanup: () => Promise<void>
let table: Table
let rules: RulesLibrary

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
  rules = (await RulesLibrary.open(RULES_FIXTURE))!
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('levelling up in the app', () => {
  it('reads the system class files, then the campaign’s (which win)', async () => {
    const lib = await loadClasses(table)
    expect(lib.get('ranger')?.source).toBe('SRD 5.2')
    expect(lib.problems).toEqual([])
    await mkdir(path.join(dir, 'classes'), { recursive: true })
    const mine = { ...lib.get('ranger')!, source: 'House', summary: 'Our ranger.' }
    await writeFile(path.join(dir, 'classes', 'ranger.json'), JSON.stringify(mine))
    await writeFile(path.join(dir, 'classes', 'broken.json'), '{ nope')
    const lib2 = await loadClasses(table)
    expect(lib2.get('ranger')?.source).toBe('House')
    expect(lib2.problems.join(' ')).toMatch(/broken\.json/)
  })

  it('the hero levels to 4: one change, one Undo, one event for the GM', async () => {
    const v = await levelUpView(table, 'hero', { classId: 'ranger' })
    expect(v).toMatchObject({ guessed: true, newClassLevel: 4, hitDie: 'd10' })
    const asi = v.choices!.find((c) => c.kind === 'asi')!
    const sp = v.choices!.find((c) => c.kind === 'spell')!
    const req = { classId: 'ranger', hp: { mode: 'fixed' as const }, picks: { [asi.key]: { asi: { dex: 1, con: 1 } }, [sp.key]: ['Absorb Elements'] }, classes: v.classes }
    const pre = await previewLevelUp(table, rules, 'hero', req)
    expect(pre.summary).toBe('Ranger 4 (Hunter)')
    expect(table.sheets.find('hero')!.values.level).toBe(3)
    await table.events.takeForGm()
    const r = await playerLevelUp(table, rules, 'hero', req)
    expect(r.hpGain).toBe(8)
    const s = table.sheets.find('hero')!
    expect(s.values).toMatchObject({ level: 4, dex: 18, con: 15 })
    expect(s.classes).toEqual([{ id: 'ranger', name: 'Ranger', level: 4, subclass: 'hunter', subclassName: 'Hunter' }])
    // The spell's details come from the rules library.
    expect(s.spells.find((x) => x.name === 'Absorb Elements')).toMatchObject({ level: 1 })
    const ev = await table.events.takeForGm()
    expect(ev).toMatch(/used the Level up button\. Hero levelled up: Ranger 4 \(Hunter\)/)
    expect(ev).toMatch(/Took the fixed HP/)
    expect(table.undoLabel()).toBe('level up to Ranger 4 (Hunter)')
    expect((await table.undoSheet()).ok).toBe(true)
    const back = table.sheets.find('hero')!
    expect(back.values.level).toBe(3)
    expect(back.classes).toBeUndefined()
    expect(back.hp.max).toBe(28)
  })

  it('the HP die is thrown once per level, and a roll uses it', async () => {
    const a = await rollLevelUpHp(table, 'hero', 'ranger')
    expect(a).toBeGreaterThanOrEqual(1)
    expect(a).toBeLessThanOrEqual(10)
    expect(await rollLevelUpHp(table, 'hero', 'ranger')).toBe(a)
    const v = await levelUpView(table, 'hero', { classId: 'ranger' })
    expect(v.hpRoll).toBe(a)
    const asi = v.choices!.find((c) => c.kind === 'asi')!
    const sp = v.choices!.find((c) => c.kind === 'spell')!
    const picks = { [asi.key]: { asi: { str: 2 } }, [sp.key]: ['Alarm'] }
    // A roll for another class wasn't thrown.
    await expect(playerLevelUp(table, rules, 'hero', { classId: 'fighter', hp: { mode: 'roll', roll: 10 }, picks: {} })).rejects.toThrow(/Throw the hit point die/)
    // The window's number is ignored: the thrown one counts.
    const r = await playerLevelUp(table, rules, 'hero', { classId: 'ranger', hp: { mode: 'roll', roll: 10 }, picks })
    expect(r.hpGain).toBe(a + 2)
    expect(await table.events.takeForGm()).toMatch(new RegExp(`HP die thrown: ${a}\\.`))
  })

  it('only the player’s own sheet, and wrong picks come back as a message', async () => {
    await expect(playerLevelUp(table, rules, 'mira', { classId: 'ranger', hp: { mode: 'fixed' }, picks: {} })).rejects.toThrow(/run by the GM/)
    await expect(playerLevelUp(table, rules, 'hero', { classId: 'ranger', hp: { mode: 'fixed' }, picks: {} })).rejects.toThrow(/Ability Score Improvement/)
  })

  it('the GM writes a homebrew subclass, checked first', async () => {
    await expect(writeClassFile(table, 'campaign', { id: 'x' })).rejects.toThrow(/doesn't fit the format/)
    await expect(writeClassFile(table, 'campaign', { schemaVersion: 1, id: 'oathless', name: 'Oathless', kind: 'subclass', parent: 'nobody', source: 'Homebrew' })).rejects.toThrow(/parent/)
    await expect(writeClassFile(table, 'world', { schemaVersion: 1, id: 'a', name: 'A', kind: 'class', source: 'H' })).rejects.toThrow(/world/)
    const r = await writeClassFile(table, 'campaign', {
      schemaVersion: 1,
      id: 'gloom-stalker-house',
      name: 'Gloom Walker',
      kind: 'subclass',
      parent: 'ranger',
      source: 'Homebrew',
      levels: { '3': [{ name: 'Dark Step', text: 'You step through shadow.' }] }
    })
    expect(r.file).toBe('campaign/classes/gloom-stalker-house.json')
    expect(JSON.parse(await readFile(path.join(dir, 'classes', 'gloom-stalker-house.json'), 'utf8')).name).toBe('Gloom Walker')
    expect((await loadClasses(table)).subclassesOf('ranger').map((s) => s.id)).toContain('gloom-stalker-house')
  })

  it('reads which abilities a feat raises', () => {
    expect(featAbilities('Ability Score Increase. Increase your Strength or Dexterity score by 1, to a maximum of 20.')).toEqual(['str', 'dex'])
    expect(featAbilities('Ability Score Increase. Increase one ability score of your choice by 1.')).toHaveLength(6)
    expect(featAbilities('You gain proficiency in a skill.')).toBeUndefined()
  })
})

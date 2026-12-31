import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { briefStatus, composeBrief, loadSystems, refreshGmInstructions } from '../../src/main/campaign'
import { changeHouseRules, houseRulesView, inspirationOnOne } from '../../src/main/houseRules'
import { flankingWith } from '../../src/main/flanking'
import { freshNote, playerLowerInitiative } from '../../src/main/tableCombat'
import { againstDc, runStep } from '../../src/main/steps'
import { playerSheetAction } from '../../src/main/sheetActions'
import { dropPendingAim, playerEffect } from '../../src/main/tablePlayer'
import { rollLevelUpHp } from '../../src/main/levelUpService'
import { HOUSE_RULES, houseRuleLines, kindHpRoll, ordinaryAmmo } from '../../src/shared/houseRules'
import { nextTurn, type Combat } from '../../src/shared/combat'
import { critDice } from '../../src/shared/sheetRolls'
import { SYSTEMS, tempCampaign } from './helpers'

let dir: string
let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS })
})
afterEach(async () => {
  await table.close()
  await cleanup()
})

const on = (key: string, choice = 'on'): Promise<void> => changeHouseRules(table, { type: 'set', key, choice })
const order = (): string => table.combat.current!.entries.map((e) => `${e.name} ${e.init}`).join(', ')
const now = (): string => table.combat.current!.entries[table.combat.current!.turn].name
const step = (s: Parameters<typeof runStep>[1]): Promise<string> => table.stage.single((id) => runStep(table, s, id))
const lastRoll = (): { reason?: string; formula: string; total: number } => table.view().rolls.at(-1)!

describe('the switches', () => {
  it('go into the GM instructions only while on, and a change makes the instructions out of step', async () => {
    const systems = await loadSystems(SYSTEMS)
    for (const sys of systems) expect(await composeBrief(sys, null, null, [], { rules: {}, own: [] })).toBe(await composeBrief(sys, null, null))
    await refreshGmInstructions(dir, systems, null)
    const brief = (): Promise<string> => readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(await brief()).not.toMatch(/House rules switched on| house=/)
    await on('criticals', 'party')
    await changeHouseRules(table, { type: 'own-add', text: '  Lucky covers   Orsa. ' })
    expect((await briefStatus(dir, systems)).state).toBe('modules')
    await refreshGmInstructions(dir, systems, null)
    expect((await briefStatus(dir, systems)).state).toBe('current')
    expect(await brief()).toMatch(/house=[0-9a-f]{10}[^>]*-->[\s\S]*### House rules switched on for this campaign[\s\S]*\*\*Deadly criticals\.\*\*[\s\S]*Lucky covers Orsa\.[\s\S]*gm-brief end/)
    // Another way to play it is a change too.
    await on('criticals', 'everyone')
    expect((await briefStatus(dir, systems)).state).toBe('modules')
    await changeHouseRules(table, { type: 'set', key: 'criticals', choice: null })
    await changeHouseRules(table, { type: 'own-on', id: houseRulesView(table).own[0].id, on: false })
    await refreshGmInstructions(dir, systems, null)
    expect(await brief()).not.toMatch(/House rules switched on| house=/)
    await expect(on('criticals', 'nobody')).rejects.toThrow(/no choice/)
    await expect(on('nonsense')).rejects.toThrow(/no house rule/)
  })

  it("copies another campaign's switches and adds its own rules once; 2e has only those that fit", async () => {
    const other = path.join(path.dirname(dir), 'Other')
    await mkdir(other)
    const rules = { flanking: 'advantage', nonsense: 'on', rests: 'sideways', twoSpells: 'on' }
    await writeFile(path.join(other, 'campaign.json'), JSON.stringify({ houseRules: { rules, own: [{ id: 'a', text: 'Dogs are never harmed.', on: true }] } }))
    await on('cleave')
    await changeHouseRules(table, { type: 'own-add', text: 'Mine.' })
    for (let i = 0; i < 2; i++) await changeHouseRules(table, { type: 'copy', dir: other })
    const v = houseRulesView(table)
    expect(v.rules).toEqual({ flanking: 'advantage', twoSpells: 'on' })
    expect(v.own.map((o) => o.text)).toEqual(['Mine.', 'Dogs are never harmed.'])
    const all = { rules: Object.fromEntries(HOUSE_RULES.map((r) => [r.key, r.choices?.[0].key ?? 'on'])), own: [] }
    expect(houseRuleLines(all, 'dnd5e')).toHaveLength(HOUSE_RULES.length)
    expect(houseRuleLines(all, 'pf2e').join('\n')).not.toMatch(/initiative|Flanking|Exhaustion/)
    expect(houseRuleLines(all, 'pf2e').join('\n')).toContain('8+1d8+8')
  })
})

describe('initiative', () => {
  const start = (): Promise<Combat> => table.initiativeStart([{ token: 'hero', init: 19 }, { token: 'mira', init: 17 }, { token: 'bandit-1', init: 12 }, { token: 'captain', init: 5 }])
  const id = (name: string): string => table.combat.current!.entries.find((e) => e.name === name)!.id

  it('just after the roll the player may drop for free, and the fight starts from the new order', async () => {
    // Off: nothing is asked.
    await start()
    expect(table.view().combat.offer).toBeUndefined()
    await on('initiativeAtRoll')
    await start()
    expect(table.view().combat.offer).toEqual([id('Hero')])
    expect(freshNote(table)).toMatch(/asking the player about Hero: end your message here/)
    await expect(playerLowerInitiative(table, id('Mira'), 3)).rejects.toThrow(/isn't yours/)
    await expect(playerLowerInitiative(table, id('Hero'), 19)).rejects.toThrow(/below 19/)
    // The GM lowers somebody of its own first: still nobody has acted.
    await table.initiativeSet('Mira', { init: 13 })
    const r = await playerLowerInitiative(table, id('Hero'), 11)
    expect(order()).toBe('Mira 13, Bandit 12, Hero 11, Bandit Captain 5')
    expect(now()).toBe('Mira')
    expect(r.settled).toBe('Initiative is settled: Hero on 11. Mira goes first.')
    expect(table.view().combat.offer).toBeUndefined()
    // It holds for the whole fight, and once somebody has acted it is over.
    for (let i = 0; i < 4; i++) await table.initiativeNext()
    expect(order()).toBe('Mira 13, Bandit 12, Hero 11, Bandit Captain 5')
    expect(freshNote(table)).toBe('')
    await expect(playerLowerInitiative(table, id('Hero'), 4)).rejects.toThrow(/not one of this campaign's house rules/)
    // Switched off while the card is up: the card goes.
    await start()
    await changeHouseRules(table, { type: 'set', key: 'initiativeAtRoll', choice: null })
    expect(table.view().combat.offer).toBeUndefined()
  })

  it('later it costs the turn: passed over this round, at the new place from the next', async () => {
    await start()
    await expect(step({ type: 'next_turn', lower_to: 3 })).rejects.toThrow(/not switched on/)
    await on('initiativeLater')
    expect(await playerLowerInitiative(table, id('Hero'), 11)).toEqual({ how: 'turn' })
    await table.playerInitiative({ type: 'next' })
    expect(now()).toBe('Mira')
    const seen = [now()]
    for (let i = 0; i < 5; i++) seen.push((await table.initiativeNext(), `${table.combat.current!.round} ${now()}`))
    expect(seen).toEqual(['Mira', '1 Bandit', '1 Bandit Captain', '2 Mira', '2 Bandit', '2 Hero'])
    // The GM's own creature, down to the very end of the round.
    expect(await step({ type: 'next_turn', lower_to: 1 })).toMatch(/^Hero gives up the turn to act on 1 from the next round\. .*Bandit Captain/s)
    await table.initiativeNext()
    expect(table.combat.current).toMatchObject({ round: 3, turn: 0 })
    expect(order()).toBe('Mira 17, Bandit 12, Bandit Captain 5, Hero 1')
    await expect(step({ type: 'next_turn', lower_to: 20 })).rejects.toThrow(/must be lower/)
  })

  it('one creature alone, and the last in the order, never get stuck', () => {
    const c = (n: number, turn: number, lowerTo: number): Combat => ({ schemaVersion: 1, active: true, round: 1, turn, entries: Array.from({ length: n }, (_x, i) => ({ id: `${i}`, name: `${i}`, init: 10 - i, hidden: false, ...(i === turn ? { lowerTo } : {}) })) })
    expect(nextTurn(c(1, 0, 3))).toMatchObject({ round: 2, turn: 0 })
    expect(nextTurn(c(3, 2, 3))).toMatchObject({ round: 2, turn: 0 })
  })
})

describe('dice', () => {
  it('works out a critical by the book and the house rule, in both games', () => {
    const cases: [string, string, string, string, string][] = [
      // dice, 5e, 5e deadly, 2e, 2e deadly
      ['1d8+3', '2d8+3', '8+1d8+3', '2d8+6', '8+1d8+6'],
      ['1d8+4d6+5', '2d8+8d6+5', '32+1d8+4d6+5', '2d8+8d6+10', '32+1d8+4d6+10'],
      ['2d6-1', '4d6-1', '12+2d6-1', '4d6-2', '12+2d6-2'],
      ['3d6kh2', '6d6kh2', '12+3d6kh2', '3d6kh2+3d6kh2', '12+3d6kh2']
    ]
    for (const [f, book, deadly, pf, pfDeadly] of cases) {
      expect(critDice(f)).toBe(book)
      expect(critDice(f, { deadly: true })).toBe(deadly)
      expect(critDice(f, { doubleAll: true })).toBe(pf)
      expect(critDice(f, { deadly: true, doubleAll: true })).toBe(pfDeadly)
    }
  })

  it("criticals on the player's sheet and in the GM's rolls follow the switch, party and enemies apart", async () => {
    const mine = async (): Promise<string> => {
      expect(await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'damage', id: 'shortsword' }, crit: true })).toMatchObject({ ok: true })
      return lastRoll().formula
    }
    const enemy = async (): Promise<string> => (await step({ type: 'roll', formula: '2d4+2', reason: 'Bandit damage', crit: 'enemy' }), lastRoll().formula)
    expect(await mine()).toMatch(/^2d6\+/)
    expect(await enemy()).toBe('4d4+2')
    await on('criticals', 'party')
    expect(await mine()).toMatch(/^6\+1d6\+/)
    expect(await enemy()).toBe('4d4+2')
    await on('criticals', 'everyone')
    expect(await enemy()).toBe('8+2d4+2')
    expect(lastRoll().reason).toBe('Bandit damage (critical)')
  })

  it('flanking is read from the map: opposite sides, both up, neither flanked', async () => {
    const put = (id: string, cell: string, more: object = {}): Promise<unknown> => table.scenes.updateToken(id, (t) => ({ ...t, cell, hidden: false, ...more }))
    const tok = (id: string): NonNullable<typeof table.scene>['tokens'][number] => table.scene!.tokens.find((t) => t.id === id)!
    const ally = (a: string, b: string): string | undefined => flankingWith(table, tok(a), tok(b))?.id
    for (const [who, at] of [['bandit-2', 'C3'], ['captain', 'B3'], ['ogre', 'T3'], ['barkeep', 'S12']]) await put(who, at)
    await put('bandit-1', 'K8')
    await put('hero', 'K9')
    await put('mira', 'K7')
    expect(ally('hero', 'bandit-1')).toBe('mira')
    await put('mira', 'L7')
    expect(ally('hero', 'bandit-1')).toBeUndefined()
    await put('hero', 'J9')
    expect(ally('hero', 'bandit-1')).toBe('mira')
    // Not with the rule off; with it on, the player's aimed attack and the GM's roll both get it.
    const swing = async (): Promise<{ reason?: string; formula: string }> => {
      await playerEffect(table, 'hero', 'shortsword', 'bandit-1')
      await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'shortsword' } })
      return lastRoll()
    }
    const plain = (await swing()).formula
    await on('flanking', 'plus2')
    expect(await swing()).toMatchObject({ formula: `${plain}+2`, reason: expect.stringContaining('flanking with Mira +2') })
    await step({ type: 'roll', formula: '1d20+4', reason: 'Mira strikes', attacker: 'mira', target: 'bandit-1' })
    expect(lastRoll().formula).toBe('1d20+4+2')
    await step({ type: 'roll', formula: '1d20+4', attacker: 'mira', target: 'bandit-1', melee: false })
    expect(lastRoll().formula).toBe('1d20+4')
    await on('flanking', 'advantage')
    expect((await swing()).formula).toMatch(/^2d20kh1/)
    await step({ type: 'roll', formula: '1d20+4', mode: 'disadvantage', attacker: 'mira', target: 'bandit-1' })
    expect(lastRoll().formula).toBe('1d20+4')
    // A bow gets nothing from it, only the disadvantage of a foe right beside him.
    await playerEffect(table, 'hero', 'longbow', 'bandit-1')
    await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'longbow' } })
    expect(lastRoll().formula).toMatch(/^2d20kl1/)
    dropPendingAim('hero')
    // Mira is flanked herself, or down: no help.
    await put('bandit-2', 'M6')
    expect(ally('hero', 'bandit-1')).toBeUndefined()
    await put('bandit-2', 'C3')
    expect(ally('hero', 'bandit-1')).toBe('mira')
    await put('mira', 'L7', { conditions: ['Stunned'] })
    expect(ally('hero', 'bandit-1')).toBeUndefined()
    // A big creature: the far side of its whole space.
    await put('mira', 'M9', { conditions: [] })
    await put('hero', 'J9')
    await put('bandit-1', 'K8', { size: 'large' })
    expect(ally('hero', 'bandit-1')).toBe('mira')
  })

  it('naturals, ammunition, Inspiration and level-up hit points', async () => {
    const roll = (value: number): Parameters<typeof againstDc>[1] => ({ total: value + 5, terms: [{ dice: [{ sides: 20, value, kept: true }] }] })
    expect(againstDc(table, roll(20), 30)).toBe('vs DC 30: failure.')
    await on('natural20')
    expect(againstDc(table, roll(20), 30)).toBe('vs DC 30: success (natural 20).')
    expect(againstDc(table, roll(1), 5)).toBe('vs DC 5: failure (natural 1).')
    expect(againstDc(table, roll(10), 15)).toBe('vs DC 15: success.')

    for (const n of ['Arrows', '20 Crossbow Bolts', 'Sling bullets', 'Arrows (quiver)']) expect(ordinaryAmmo(n), n).toBe(true)
    for (const n of ['Arrows +1', 'Silvered Arrows', 'Arrow of Slaying', 'Ki', 'Walloping Ammunition']) expect(ordinaryAmmo(n), n).toBe(false)
    const arrows = (): number => table.sheets.find('hero')!.resources.find((r) => r.name === 'Arrows')!.current
    const had = arrows()
    const shoot = (): Promise<unknown> => playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'longbow' } })
    await shoot()
    expect(arrows()).toBe(had - 1)
    await on('ammunition')
    await shoot()
    await step({ type: 'roll', sheet: 'hero', check: 'Longbow' })
    expect(arrows()).toBe(had - 1)

    const insp = (): unknown => table.sheets.find('hero')!.values.heroic_inspiration ?? 0
    await playerSheetAction(table, 'hero', { type: 'set', key: 'values.heroic_inspiration', value: 0 })
    const one = (nat: number): Promise<string | null> => inspirationOnOne(table, table.sheets.find('hero')!, nat)
    expect(await one(1)).toBeNull()
    await on('inspirationOnOne')
    expect(await one(2)).toBeNull()
    expect(await one(1)).toMatch(/gains Heroic Inspiration/)
    expect(await one(1)).toBeNull()
    expect(insp()).toBe(1)
    await on('inspirationThree')
    for (let i = 0; i < 4; i++) await one(1)
    expect(insp()).toBe(3)
    await playerSheetAction(table, 'hero', { type: 'set', key: 'values.heroic_inspiration', value: 7 })
    expect(insp()).toBe(3)

    expect([6, 8, 10, 12].map((d) => kindHpRoll(1, d))).toEqual([3, 4, 5, 6])
    expect(kindHpRoll(9, 10)).toBe(9)
    await on('levelHp')
    expect(await rollLevelUpHp(table, 'hero', 'ranger')).toBeGreaterThanOrEqual(5)
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { changeHouseRules } from '../../src/main/houseRules'
import { playerDamageRolled, playerParts, rememberHit } from '../../src/main/tableAttack'
import { checkStep, isMultiStep, runMultiStep, type Step } from '../../src/main/steps'
import { cleanDefences, critTraits, parseDamage, parseDefences, settle, type DicePart } from '../../src/shared/defences'
import type { Token } from '../../src/shared/scene'
import { SYSTEMS } from './helpers'

// Attacks the app settles from the roll to the HP, in both games.

let tmp: string
let table: Table

async function open(system: string): Promise<void> {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'attacks-'))
  const dir = path.join(tmp, 'camp')
  await cp(path.join(SYSTEMS, system, 'template'), dir, { recursive: true })
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS })
}
afterEach(async () => {
  if (!tmp) return
  await table.close()
  await rm(tmp, { recursive: true, force: true })
  tmp = ''
})

const play = async (s: Step): Promise<string> => {
  checkStep(table, s)
  if (!isMultiStep(s)) throw new Error('not a step of several throws')
  return table.stage.section(() => runMultiStep(table, s))
}
const held = (s: Step): Promise<string> => play(s).then((x) => { throw new Error(`went through: ${x}`) }, (e: Error) => (e.constructor.name === 'HeldError' ? e.message : Promise.reject(e)))
const put = (id: string, x: Partial<Token>): Promise<unknown> => table.scenes.updateToken(id, (t) => ({ ...t, ...x }))
const hp = (id: string): number => table.tokenState(table.scenes.findToken(id)).hp!.current
const club = { type: 'attack', attacker: 'bandit-1', weapon: 'Club', damage: '1d6+2 bludgeoning' } as const
const undelivered = (): string => table.events.undelivered().map((e) => e.text).join('\n')

describe('what a creature resists', () => {
  it('takes it off the sum, the way each game does', () => {
    const sums: ['dnd5e' | 'pf2e', string, string, string[], number][] = [
      ['dnd5e', '7 fire + 5 slashing', 'resist fire', [], 8],
      ['dnd5e', '7 fire', 'immune fire', [], 0],
      ['dnd5e', '7 fire', 'vulnerable fire', [], 14],
      ['dnd5e', '7 fire', 'none', [], 7],
      ['pf2e', '7 fire + 9 slashing', 'resist fire 5, physical 10', [], 2],
      ['pf2e', '9 slashing', 'resist physical 5 (except silver)', ['silver'], 9],
      ['pf2e', '9 slashing', 'resist physical 5 (except silver)', [], 4],
      ['pf2e', '7 cold', 'weak cold 5', [], 12]
    ]
    for (const [family, dmg, line, tags, total] of sums) {
      const parts = parseDamage(dmg).map((p: DicePart) => ({ ...p, amount: Number(p.dice) }))
      expect([dmg, line, settle(parts, parseDefences(line), family, tags).total]).toEqual([dmg, line, total])
    }
    expect(cleanDefences('what a strange thing')).toBeNull()
    expect(critTraits('Deadly d10', '1d8').more).toMatch(/d10/)
  })
})

describe('an attack step in 5e', () => {
  beforeEach(() => open('dnd5e-2024'))

  it('asks for what is missing before a die is thrown, keeps the answer, and tells of it no more', async () => {
    await put('bandit-1', { cell: 'L10', ac: undefined })
    const s: Step = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Shortsword' }
    expect(await held(s)).toMatch(/Bandit's AC\?.*What does Bandit resist\?.*Nothing of it was shown/)
    expect(table.view().rolls).toHaveLength(0)
    await put('bandit-1', { ac: 1 })
    expect(await play({ ...s, defences: 'immune piercing', to_hit: '+10' })).toMatch(/vs AC 1, a (critical )?hit.*takes no damage.*immune to piercing/)
    // The other bandit shares the stat block, so it needs no asking.
    expect(table.scenes.findToken('bandit-2').defences).toBe('immune piercing')
    expect(hp('bandit-1')).toBe(11)
    // What he sees never says why.
    expect(table.view().log.map((l) => l.text).join('\n')).not.toMatch(/immune|AC 1\b/)
  })

  it('stops for a reaction of the player once the blow lands, and goes on with the answer', async () => {
    await put('bandit-1', { cell: 'J9' })
    await table.sheets.update('hero', (x) => ({ ...x, defences: 'none', features: [{ id: 'shield', name: 'Shield', kind: 'reaction', text: 'When hit by an attack, you gain +5 to AC, including against the triggering attack.' }] }))
    const s: Step = { ...club, target: 'hero', attack_bonus: 40 }
    const before = hp('hero')
    expect(await held(s)).toMatch(/could help \(Hero: Shield\).*ask what they do.*hit: true/)
    expect(hp('hero')).toBe(before)
    const rolls = table.view().rolls.length
    expect(await play({ ...s, hit: false })).toMatch(/a miss/)
    expect(hp('hero')).toBe(before)
    expect(table.view().rolls).toHaveLength(rolls)
    expect(await play({ ...s, hit: true })).toMatch(/Hero takes \d+ bludgeoning/)
    expect(hp('hero')).toBeLessThan(before)
    // The player rolls their own attacks.
    expect(() => checkStep(table, { type: 'attack', attacker: 'hero', target: 'bandit-1' })).toThrow(/roll their own/)
  })

  it('a critical follows the house rule, and only for the side it is meant for', async () => {
    await put('bandit-1', { cell: 'L10', ac: 5, defences: 'none', hp: { current: 90, max: 90 } })
    await table.sheets.update('mira', (x) => ({ ...x, defences: 'none', hp: { ...x.hp, current: 90, max: 90 } }))
    const foe: Step = { ...club, target: 'mira', attack_bonus: 0, hit: true, crit: true }
    const ally: Step = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Shortsword', hit: true, crit: true }
    expect(await play(foe)).toMatch(/2d6 \[/)
    await changeHouseRules(table, { type: 'set', key: 'criticals', choice: 'party' })
    expect(await play(foe)).toMatch(/2d6 \[/)
    expect(await play(ally)).toMatch(/6 \+ 1d6 \[/)
    await changeHouseRules(table, { type: 'set', key: 'criticals', choice: 'everyone' })
    expect(await play(foe)).toMatch(/6 \+ 1d6 \[/)
  })

  it('his own damage comes off whom he hit, or the GM is told what is missing', async () => {
    await put('bandit-1', { cell: 'J9', ac: 5, defences: 'resist piercing', hp: { current: 30, max: 30 } })
    const sheet = table.sheets.require('hero')
    const roll = async (n: number, target = 'bandit-1'): Promise<void> => {
      rememberHit(table, 'hero', { item: 'shortsword', target, crit: false })
      await playerDamageRolled(table, 'hero', 'shortsword', playerParts(table, sheet, { kind: 'damage', id: 'shortsword' }, false), [n], { crit: false })
    }
    await roll(9)
    expect(hp('bandit-1')).toBe(26)
    expect(undelivered()).toMatch(/Shortsword dealt 9 piercing damage, taken off already/)
    // One hit is paid for once.
    await playerDamageRolled(table, 'hero', 'shortsword', [{ dice: '9' }], [9], { crit: false })
    expect(hp('bandit-1')).toBe(26)
    await put('bandit-2', { defences: undefined })
    await roll(9, 'bandit-2')
    expect(hp('bandit-2')).toBe(11)
    expect(undelivered()).toMatch(/NOT taken it off: What does Bandit 2 resist\?.*type: "damage"/)
  })

  it('spells and other damage: one roll, half on a save, each by what it resists', async () => {
    await put('ogre', { cell: 'L8', hidden: false, ac: 5, defences: 'vulnerable force; immune fire', hp: { current: 90, max: 90 } })
    await put('bandit-1', { ac: 5, defences: 'none', hp: { current: 90, max: 90 } })
    await put('bandit-2', { cell: 'J6', ac: 5, defences: 'none', hp: { current: 90, max: 90 } })
    const cast = { type: 'cast_spell', caster: 'mira', spend: false } as const
    await play({ ...cast, spell: 'Fireball', at: 'H6', targets: ['bandit-1', 'bandit-2', 'ogre'], damage: '8d6 fire', saved: [false, true, false] })
    const full = 90 - hp('bandit-1')
    expect(full).toBeGreaterThan(7)
    expect([90 - hp('bandit-2'), hp('ogre')]).toEqual([Math.floor(full / 2), 90])
    expect(await play({ ...cast, spell: 'Magic Missile', targets: ['ogre', 'ogre', 'bandit-2'], damage: '1d4+1 force' })).toMatch(/1d4 \[\d\] \+ 1 \+ 1d4 \[\d\] \+ 1/)
    expect(hp('ogre')).toBeLessThan(90)
    // His own save is his to roll; nothing plays until it is known.
    await table.sheets.update('hero', (x) => ({ ...x, defences: 'none' }))
    const breath: Step = { type: 'damage', what: 'Fire Breath', damage: '20 fire', targets: ['bandit-1', 'hero'], save: 'dex', save_dc: 40, save_bonus: 0 }
    const [was, his] = [hp('bandit-1'), hp('hero')]
    expect(await held(breath)).toMatch(/ask them for a Dexterity save/)
    expect(await play({ ...breath, saved: [null, true] })).toMatch(/failed|saved/)
    expect([was - hp('bandit-1'), his - hp('hero')]).toEqual([20, 10])
  })
})

describe('an attack step in 2e', () => {
  it('counts the multiple attack penalty on its own turn, and asks about silver', async () => {
    await open('pf2e-remaster')
    await put('bandit-1', { cell: 'L10', ac: 15, defences: 'resist physical 3 (except silver)', hp: { current: 90, max: 90 } })
    await table.sheets.update('mira', (x) => ({ ...x, defences: 'none', hp: { ...x.hp, current: 200, max: 200 } }))
    const entry = { id: 'a', name: 'Bandit', init: 20, hidden: false, tokenId: 'bandit-1' }
    await table.combat.update(() => ({ next: { schemaVersion: 1, active: true, round: 1, turn: 0, entries: [entry] }, result: null }))
    const s: Step = { ...club, target: 'mira', attack_bonus: 9, no_reaction: true }
    for (const how of [/1d20 \[\d+\] \+ 9 = /, /\+ 9 - 5 = .*second attack -5/, /\+ 9 - 10 = .*third attack -10/, /third attack -10/]) expect(await play(s)).toMatch(how)
    const staff: Step = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Staff', to_hit: '+30' }
    expect(await held(staff)).toMatch(/gets_past \["silver"\]/)
    expect(await play({ ...staff, gets_past: [] })).toMatch(/resist/)
  })
})

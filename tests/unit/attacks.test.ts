import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { critFrom, floors, saveSkill } from '../../src/main/attackSkills'
import { addStatus, endStatusFull, statusList } from '../../src/main/tableStatuses'
import { changeHouseRules } from '../../src/main/houseRules'
import { acAgainst, attackPenalty, playerDamageRolled, playerMods, playerParts, rememberHit } from '../../src/main/tableAttack'
import { sightReport, tokenSpot } from '../../src/main/tableCover'
import { coverOnSave, newFight } from '../../src/main/tableDamage'
import { playerSheetAction } from '../../src/main/sheetActions'
import { dropPendingAim, playerAttackRolled, playerEffect } from '../../src/main/tablePlayer'
import { checkStep, isMultiStep, runMultiStep, runStep, type Step } from '../../src/main/steps'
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
    // A hero's deadly dice grow with the striking rune.
    expect(['1d8', '2d8', '3d8', '4d8'].map((d) => critTraits('deadly d10', d, true).more)).toEqual(['1d10', '1d10', '2d10', '3d10'])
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
    // What his weapon gets past is asked once a fight: his next hit comes off by itself.
    await put('bandit-2', { defences: 'resist piercing (except silver)', hp: { current: 40, max: 40 } })
    await roll(8, 'bandit-2')
    expect(undelivered()).toMatch(/NOT taken it off.*gets_past.*by: "hero"/)
    await play({ type: 'damage', what: 'Shortsword', damage: '8 piercing', targets: ['bandit-2'], by: 'hero', gets_past: [] })
    expect(hp('bandit-2')).toBe(36)
    await roll(8, 'bandit-2')
    expect(hp('bandit-2')).toBe(32)
  })

  it('who ignores cover shoots past it, in the melee and from afar; everybody else does not', async () => {
    // A row of three: the captain stands between them, so there is half cover.
    await put('bandit-1', { cell: 'D11', ac: 12, defences: 'none', hp: { current: 900, max: 900 } })
    await put('captain', { cell: 'G11', hidden: true })
    await put('bandit-2', { cell: 'K10' })
    await put('mira', { cell: 'J11' })
    await put('hero', { cell: 'K11' })
    await put('barkeep', { cell: 'C2' })
    const feature = (name: string, text = ''): object => ({ features: [{ id: 'f', name, text }] })
    const shoot = async (sheet: object, weapon = 'Longbow', more: object = {}): Promise<string> => {
      await table.sheets.update('mira', (x) => ({ ...x, features: [], spells: [], actions: [
        { id: 'longbow', name: 'Longbow', kind: 'ranged', attack: 5, damage: '1d8', damageType: 'piercing', range: '150/600 ft.' },
        { id: 'fire-bolt', name: 'Fire Bolt', kind: 'spell', attack: 5, damage: '1d10', damageType: 'fire', range: '120 ft.' }
      ], ...sheet }) as typeof x)
      return play({ type: 'attack', attacker: 'mira', target: 'bandit-1', weapon, no_reaction: true, ...more } as Step)
    }
    const plain = await shoot({})
    expect(plain).toMatch(/vs AC 14 \(cover \+2\).*right beside Mira.*half cover \(\+2 AC/)
    const sharp = await shoot(feature('Sharpshooter'))
    expect(sharp).toMatch(/vs AC 12 \(Sharpshooter ignores the cover\).*doesn't count: Sharpshooter ignores it/)
    expect(sharp).not.toMatch(/disadvantage|\+2 AC/)
    // Each feat for its own kind of attack, and words on the sheet as good as a name.
    const cases: [string, string, string, number][] = [
      ['Sharpshooter', '', 'Fire Bolt', 14],
      ['Spell Sniper', '', 'Fire Bolt', 12],
      ['Spell Sniper', '', 'Longbow', 14],
      ['Feats', 'Alert, Sharpshooter', 'Longbow', 12],
      ['Keen Eye', 'Your ranged weapon attacks ignore half cover.', 'Longbow', 12],
      ['Aimed Shot', 'As a bonus action, your next attack ignores half cover.', 'Longbow', 14]
    ]
    for (const [name, words, weapon, ac] of cases) expect(await shoot(feature(name, words), weapon, { mode: 'normal' }), `${name} ${weapon}`).toMatch(new RegExp(`vs AC ${ac} `))
    // A bare roll tells the GM as well, and so does check_sight's report.
    await table.sheets.update('mira', (x) => ({ ...x, ...feature('Sharpshooter') }) as typeof x)
    expect(sightReport(table, table.scenes.findToken('mira'))).toMatch(/Mira's ranged weapon attacks ignore half and three-quarters cover \(Sharpshooter\)/)
    // The player's own aimed shot: 13 hits AC 12, and would miss it behind cover.
    for (const [name, says] of [['Sharpshooter', /hits Bandit \(13 vs AC 12: Sharpshooter ignores the cover\)/], ['Alert', /misses Bandit \(13 vs AC 14: cover \+2\)/]] as const) {
      await table.sheets.update('hero', (x) => ({ ...x, ...feature(name) }) as typeof x)
      expect(await playerEffect(table, 'hero', 'longbow', 'bandit-1')).toBe('pending')
      await playerAttackRolled(table, 'hero', { item: 'longbow', total: 13, nat: 8 })
      expect(undelivered()).toMatch(says)
    }
  })

  it('a foe right beside the player spoils his own shot, unless it cannot, or his feats say otherwise', async () => {
    await put('bandit-1', { cell: 'D11', hidden: false, conditions: [] })
    await put('bandit-2', { cell: 'K10', hidden: false, conditions: [] })
    for (const [id, cell] of [['captain', 'B2'], ['ogre', 'T3'], ['barkeep', 'C2'], ['mira', 'M13'], ['hero', 'K11']]) await put(id, { cell })
    const shoot = async (o: { item?: string; mode?: 'advantage' | 'disadvantage'; feat?: [string, string]; at?: string | null } = {}): Promise<{ formula: string; reason?: string }> => {
      const { item = 'bow', mode, feat, at = 'bandit-1' } = o
      await table.sheets.update('hero', (x) => ({ ...x, conditions: [], features: feat ? [{ id: 'f', name: feat[0], text: feat[1] }] : [], actions: [
        { id: 'bow', name: 'Longbow', kind: 'ranged', attack: 5, damage: '1d8', damageType: 'piercing', range: '150/600 ft.' },
        { id: 'xbow', name: 'Hand Crossbow', kind: 'ranged', attack: 5, damage: '1d6', damageType: 'piercing', range: '30/120 ft.' },
        { id: 'dagger', name: 'Dagger', attack: 5, damage: '1d4', damageType: 'piercing', range: '20/60 ft.', notes: 'Finesse, light, thrown' },
        { id: 'bolt', name: 'Fire Bolt', kind: 'spell', attack: 5, damage: '1d10', damageType: 'fire', range: '120 ft.', effect: 'arrow' },
        { id: 'whip', name: 'Thorn Whip', kind: 'spell', attack: 5, damage: '1d6', damageType: 'piercing', range: '30 ft.', effect: 'arrow' }
      ] }) as unknown as typeof x)
      dropPendingAim('hero')
      if (at) expect(await playerEffect(table, 'hero', item, at)).toBe('pending')
      const r = await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: item }, ...(mode ? { mode } : {}) })
      expect(r).toEqual({ ok: true })
      return table.view().rolls.at(-1)!
    }
    const beside = await shoot()
    expect(beside.formula).toBe('2d20kl1+5')
    expect(beside.reason).toMatch(/Bandit 2 is right beside .*, with disadvantage/)
    const text = 'Being within 5 feet of an enemy doesn’t impose Disadvantage on your ranged attack rolls.'
    const cases: [string, Parameters<typeof shoot>[0], string][] = [
      ['advantage cancels', { mode: 'advantage' }, '1d20+5'],
      ['chosen as well', { mode: 'disadvantage' }, '2d20kl1+5'],
      ['at the foe beside him', { at: 'bandit-2' }, '2d20kl1+5'],
      ['not aimed', { at: null }, '2d20kl1+5'],
      ['a spell', { item: 'bolt' }, '2d20kl1+5'],
      ['a melee spell', { item: 'whip' }, '1d20+5'],
      ['a dagger thrown', { item: 'dagger' }, '2d20kl1+5'],
      ['a dagger in the hand', { item: 'dagger', at: 'bandit-2' }, '1d20+5'],
      ['Sharpshooter', { feat: ['Sharpshooter', ''] }, '1d20+5'],
      ['Sharpshooter, a spell', { item: 'bolt', feat: ['Sharpshooter', ''] }, '2d20kl1+5'],
      ['Spell Sniper', { item: 'bolt', feat: ['Spell Sniper', ''] }, '1d20+5'],
      ['Crossbow Expert', { item: 'xbow', feat: ['Crossbow Expert', ''] }, '1d20+5'],
      ['Crossbow Expert, a bow', { feat: ['Crossbow Expert', text] }, '2d20kl1+5'],
      ['in words', { feat: ['Steady Hands', text] }, '1d20+5']
    ]
    for (const [name, o, formula] of cases) expect.soft((await shoot(o)).formula, name).toBe(formula)
    // Who can't act or see, stands off, is no foe, or that the player doesn't know of.
    const foes: [string, Partial<Token>][] = [['stunned', { conditions: ['Stunned'] }], ['blinded', { conditions: ['Blinded'] }], ['ten feet off', { cell: 'K9' }], ['a friend', { side: 'ally' }], ['hidden', { hidden: true }]]
    for (const [name, x] of foes) {
      await put('bandit-2', { cell: 'K10', hidden: false, conditions: [], side: 'enemy', ...x })
      expect.soft((await shoot()).formula, name).toBe('1d20+5')
    }
    dropPendingAim('hero')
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

  it('spell attacks, saves and helpless creatures count like everything else', async () => {
    const big = { hidden: false, defences: 'none', hp: { current: 900, max: 900 } }
    await put('bandit-1', { cell: 'L10', ac: 5, ...big })
    await put('ogre', { cell: 'C2', ac: 5, ...big })
    const cast = { type: 'cast_spell', caster: 'mira', target: 'bandit-1', attack_bonus: 60, spend: false, no_reaction: true } as const
    // A ranged spell with a foe beside, a blinded caster, a target that can't move (and is hit critically up close).
    expect(await play({ ...cast, spell: 'Fire Bolt', damage: '1d10 fire' } as Step)).toMatch(/right beside Mira.*2d20kl1/)
    await put('bandit-1', { conditions: ['Paralyzed'] })
    expect(await play({ ...cast, spell: 'Shocking Grasp', damage: '1d8 lightning' } as Step)).toMatch(/is paralyzed.*2d20kh1.*a critical hit.*2d8/)
    // The player's own hit from beside it is critical too.
    await put('hero', { cell: 'L11' })
    await playerEffect(table, 'hero', 'shortsword', 'bandit-1')
    await playerAttackRolled(table, 'hero', { item: 'shortsword', total: 30, nat: 12 })
    expect(undelivered()).toMatch(/Shortsword critically hits Bandit/)
    // Bless and Bane count by themselves, once.
    await table.stage.section(() => addStatus(table, { name: 'Bless', caster: 'hero', targets: ['mira', 'bandit-1'], effect: '+1d4 to attack rolls and saving throws' }))
    const stab: Step = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Shortsword', no_reaction: true }
    for (const x of [{}, { to_hit: '+1d4' }]) expect((await play({ ...stab, ...x })).match(/1d4 \[/g)).toHaveLength(1)
    // Cover from where the blast is helps a Dexterity save, and only that one; stone resists everything.
    await put('bandit-1', { conditions: ['Petrified'] })
    expect(await play({ type: 'damage', what: 'Rubble', damage: '20 bludgeoning', targets: ['bandit-1'] })).toMatch(/takes 10 /)
    await put('bandit-1', { cell: 'D11', conditions: [] })
    await put('captain', { cell: 'G11', hidden: false })
    await put('mira', { cell: 'J11' })
    const [me, him] = ['mira', 'bandit-1'].map((x) => table.scenes.findToken(x))
    expect([coverOnSave(table, tokenSpot(me), him, 'Dexterity'), coverOnSave(table, tokenSpot(me), him, 'Wisdom')]).toEqual([2, 0])
    // In a fight nobody acts who can't, unless the GM says so twice; what is missing is asked before a slot is gone.
    await table.initiativeStart([{ token: 'mira', init: 15 }, { token: 'bandit-1', init: 10 }])
    await table.sheets.update('mira', (x) => ({ ...x, conditions: ['Stunned'] }))
    expect(await held({ ...cast, spell: 'Fire Bolt' } as Step)).toMatch(/Mira is stunned and can't act/)
    await put('bandit-1', { ac: undefined })
    expect(() => checkStep(table, { ...cast, spell: 'Fire Bolt' } as Step)).toThrow(/Bandit's AC/)
  })
})

describe('feats, features and weapons the app counts by itself in 5e', () => {
  type Act = { name: string; [k: string]: unknown }
  const AT = { attack: 40, damage: '1d8+3', damageType: 'slashing' }
  /** Mira (fresh each time) attacks Bandit with this, in melee unless told otherwise. */
  const strike = async (feature: string | [string, string][], act: Act, more: object = {}, sheet: object = {}): Promise<string> => {
    const features = (typeof feature === 'string' ? (feature ? [[feature, '']] : []) : feature).map(([name, text], i) => ({ id: `f${i}`, name, text }))
    await table.sheets.update('mira', (x) => ({ ...x, features, spells: [], actions: [{ id: 'a', ...AT, ...act }], ...sheet }) as unknown as typeof x)
    return play({ type: 'attack', attacker: 'mira', target: 'bandit-1', no_reaction: true, ...more } as Step)
  }
  beforeEach(async () => {
    await open('dnd5e-2024')
    await put('bandit-1', { cell: 'K10', ac: 12, defences: 'none', hp: { current: 900, max: 900 } })
    await put('mira', { cell: 'K11' })
    await put('hero', { cell: 'B2' })
    for (const [id, cell] of [['bandit-2', 'C2'], ['captain', 'D2'], ['ogre', 'E2'], ['barkeep', 'B4']]) await put(id, { cell, hidden: true })
  })

  it('advantage and damage that come from a feature, and nothing twice', async () => {
    const rapier = { name: 'Rapier', damageType: 'piercing' }
    const sword = { name: 'Greatsword', notes: 'Heavy, Two-Handed' }
    // Alone there is no pack and nothing to sneak behind.
    expect(await strike('Pack Tactics', rapier)).not.toMatch(/advantage/)
    expect(await strike([['Sneak Attack (3d6)', '']], rapier)).not.toMatch(/3d6/)
    await put('hero', { cell: 'L9' })
    const cases: [string, string | [string, string][], Act, object, RegExp, RegExp?][] = [
      ['pack', 'Pack Tactics', rapier, {}, /advantage: Pack Tactics with Hero/],
      ['sneak', [['Sneak Attack (3d6)', '']], rapier, {}, /3d6 \[.*\(Sneak Attack\)/],
      ['sneak under another name', [['Reads the hands', 'As Sneak Attack, 5d6']], rapier, {}, /5d6 \[/],
      ['no sneaking with a greatsword', [['Sneak Attack (3d6)', '']], sword, {}, /a (critical )?hit/, /3d6/],
      ['sneak given by the GM', [['Sneak Attack (3d6)', '']], rapier, { extra_damage: '3d6' }, /3d6|6d6/, /Sneak Attack\)/],
      ['radiant', 'Radiant Strikes', sword, {}, /1d8 \[\d\][^.]*radiant|2d8 \[[^.]*radiant/],
      ['radiant is on the sheet already', 'Radiant Strikes', { ...sword, extraDamage: '1d8 radiant' }, {}, /radiant/, /Radiant Strikes/],
      ['colossus', [["Hunter's Prey", 'Colossus Slayer: 1d8 extra once a turn']], sword, {}, /\(Colossus Slayer\)/],
      ["the book's text leaves the prey open", [["Hunter's Prey", 'You gain one of the following feature options of your choice. Colossus Slayer. Horde Breaker.']], sword, {}, /a (critical )?hit/, /Colossus/],
      ["the book's text starts at 1d6", [['Sneak Attack', 'Once per turn, you can deal an extra 1d6 damage. The extra damage increases as you gain Rogue levels, as shown in the table.']], rapier, {}, /1d6 \[\d\][^.]*\(Sneak|\dd6 \[[^.]*\(Sneak/],
      ['two hands', 'Great Weapon Fighting', sword, {}, /d8min3/],
      ['one hand', 'Great Weapon Fighting', { name: 'Longsword' }, {}, /a (critical )?hit/, /min3/],
      ['the GM gives the damage', [['Sneak Attack (3d6)', '']], rapier, { damage: '5 piercing' }, /5 piercing/, /3d6/]
    ]
    for (const [name, f, act, more, want, not] of cases) {
      const out = await strike(f, act, more)
      expect.soft(out, name).toMatch(want)
      if (not) expect.soft(out, name).not.toMatch(not)
    }
    // Resting on these, the GM is not asked to weigh them.
    expect(table.view().log.map((l) => l.text).join()).not.toMatch(/Weigh/)
  })

  it('critical hits: from 19 or 18 with the right feature, with dice of their own', () => {
    const sheet = (name: string, text = '', more = {}): never => ({ ...table.sheets.require('mira'), features: [{ id: 'f', name, text }], ...more }) as never
    const cases: [string, string, string, 'weapon' | 'spell', number][] = [
      ['Improved Critical', '', '', 'weapon', 19],
      ['Improved Critical', '', '', 'spell', 20],
      ['Superior Critical', 'You score a Critical Hit on a roll of 18-20.', '', 'weapon', 18],
      ['Champion', 'Your attack rolls with weapons can score a Critical Hit on a roll of 19 or 20 on the d20.', '', 'weapon', 19],
      ["Hexblade's Curse", 'Against the cursed target you score a critical hit on a 19 or 20.', '', 'weapon', 20],
      ['Alert', '', 'Crits on 19-20.', 'weapon', 19],
      ['Feats', 'Alert, Improved Critical', '', 'weapon', 19]
    ]
    for (const [name, text, notes, kind, from] of cases) expect(critFrom(table, sheet(name, text), { kind, ranged: false, notes }), name).toBe(from)
    const hero = (name: string): never => sheet(name, '', { id: 'hero', actions: [{ id: 'a', name: 'Rapier', attack: 5, damage: '1d8+3', damageType: 'piercing' }] })
    expect(playerParts(table, hero('Piercer'), { kind: 'damage', id: 'a' }, true).map((p) => p.dice)).toEqual(['2d8+3', '1d8'])
    expect(playerParts(table, hero('Piercer'), { kind: 'damage', id: 'a' }, false).map((p) => p.dice)).toEqual(['1d8+3'])
    // A die of fire never counts as a 1 for an Elemental Adept of fire, and only in a spell of fire.
    for (const [type, dice] of [['fire', '8d6min2'], ['cold', '8d6']]) expect(floors(table, sheet('Elemental Adept: fire'), { name: 'x' }, 'spell', true, [{ dice: '8d6', type }]).parts[0].dice).toBe(dice)
  })

  it('what the target shrugs off by itself, and who gets past it', () => {
    const sum = (dmg: string, line: string, more: Parameters<typeof settle>[4]): number => settle(parseDamage(dmg).map((p) => ({ ...p, amount: Number(p.dice) })), parseDefences(line), 'dnd5e', [], more).total
    const master = { less: { amount: 5, name: 'Heavy Armor Master' } }
    expect([sum('11 slashing', 'none', master), sum('11 fire', 'none', master), sum('11 slashing', 'resist slashing', master), sum('3 slashing + 4 piercing', 'none', master)]).toEqual([6, 11, 3, 2])
    expect([sum('10 fire', 'resist fire', { pierce: ['fire'] }), sum('10 fire', 'immune fire', { pierce: ['fire'] }), sum('10 fire', 'resist fire', { pierce: ['cold'] })]).toEqual([10, 0, 5])
  })

  it('a javelin strikes up close and flies from afar; a halberd reaches 10 ft; a miss with a greatsword grazes', async () => {
    expect(await strike('', { name: 'Javelin', range: '30/120 ft.' })).not.toMatch(/right beside/)
    await put('mira', { cell: 'K12' })
    expect(await strike('', { name: 'Halberd *Mam*' })).toMatch(/hit/)
    expect(await strike('', { name: 'Javelin' })).toMatch(/hit/)
    await put('mira', { cell: 'K11' })
    const graze = [['Weapon Mastery', 'Greatsword, longbow']] as [string, string][]
    const before = hp('bandit-1')
    expect(await strike(graze, { name: 'Greatsword', attack: 'str_mod + 2' }, { hit: false }, { values: { ...table.sheets.require('mira').values, str: 18 } })).toMatch(/4 slashing \(Graze\)/)
    expect(before - hp('bandit-1')).toBe(4)
    for (const f of [graze, [['Weapon Mastery', 'Two kinds of weapons of your choice, such as Maces and Greatswords.']] as [string, string][]]) expect(await strike(f, { name: f === graze ? 'Mace' : 'Greatsword' }, { hit: false })).not.toMatch(/takes/)
  })

  it('marks, rage and dodging that run on the table count without the GM', async () => {
    const under = (name: string, target: string, more = {}): Promise<string> => table.stage.section(() => addStatus(table, { name, caster: 'mira', targets: [target], ...more }))
    const axe = { name: 'Greataxe' }
    await under("Hunter's Mark", 'bandit-1', { preset: 'hunters-mark' })
    expect(await strike('', axe)).toMatch(/d6 \[[^.]*force \(Hunter's Mark\)/)
    await under('Rage', 'mira')
    expect(await strike([['Rage', '+2 damage']], axe)).toMatch(/Rage \+2/)
    await under('Vexed', 'bandit-1')
    expect(await strike('', axe)).toMatch(/Bandit is vexed/)
    expect(statusList(table).some((s) => s.name === 'Vexed')).toBe(false)
    await under('Dodge', 'bandit-1')
    expect(await strike('', axe)).toMatch(/disadvantage: Bandit dodges/)
    // Raging, ordinary blows count for half.
    await table.sheets.update('mira', (x) => ({ ...x, defences: 'none', hp: { ...x.hp, current: 50, max: 50 } }))
    await play({ ...club, target: 'mira', damage: '10 slashing', attack_bonus: 40, hit: true })
    expect(hp('mira')).toBe(45)
  })

  it('saves: Evasion, Magic Resistance and Danger Sense', async () => {
    const mira = table.scenes.findToken('mira')
    const having = (name: string): Promise<unknown> => table.sheets.update('mira', (x) => ({ ...x, features: [{ id: 'f', name, text: '' }], defences: 'none', hp: { ...x.hp, current: 90, max: 90 } }) as unknown as typeof x)
    await having('Evasion')
    const fire: Step = { type: 'damage', what: 'Fire', damage: '20 fire', targets: ['mira'], save: 'dex', save_dc: 15 }
    await play({ ...fire, saved: true } as Step)
    expect(hp('mira')).toBe(90)
    await play({ ...fire, saved: false } as Step)
    expect(hp('mira')).toBe(80)
    await having('Magic Resistance')
    expect([saveSkill(table, mira, 'Wisdom', true).edge, saveSkill(table, mira, 'Wisdom', false).edge]).toEqual([['Magic Resistance'], []])
    await having('Danger Sense')
    expect(await play(fire)).toMatch(/Danger Sense.*2d20kh1/)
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
    // The answer holds for this weapon until the fight ends, unless a spell changes the weapon or the GM says otherwise.
    expect(await play(staff)).toMatch(/resist/)
    expect(await play({ ...staff, gets_past: ['silver'] })).not.toMatch(/resist/)
    expect(await play(staff)).not.toMatch(/resist/)
    const oil = await addStatus(table, { name: 'Magic Weapon', targets: ['mira'], effect: 'its weapon is magical' })
    expect(oil).toMatch(/Magic Weapon/)
    expect(await held(staff)).toMatch(/gets_past/)
    await endStatusFull(table, 'magic-weapon', '')
    const blow: Step = { type: 'damage', what: 'Fist', damage: '9 bludgeoning', targets: ['bandit-1'] }
    expect(await held({ ...blow, by: 'mira' } as Step)).toMatch(/gets_past/)
    expect(await play({ ...blow, by: 'mira', gets_past: [] } as Step)).toMatch(/resists physical/)
    expect(await play({ ...blow, by: 'mira' } as Step)).toMatch(/resists physical/)
    expect(await held(blow)).toMatch(/gets_past/)
    newFight(table)
    expect(await held(staff)).toMatch(/gets_past/)
    // Lasting damage doubles on a critical hit; an enfeebled arm hits softer, but a hit always hurts.
    expect(await play({ ...s, target: 'mira', hit: true, crit: true, damage: '1d6 slashing + 1d4 persistent bleed' } as Step)).toMatch(/also takes 2d4 persistent bleed/)
    await put('bandit-1', { conditions: ['Enfeebled 3'] })
    expect(await play({ ...s, hit: true, damage: '2 slashing' } as Step)).toMatch(/Mira takes 1 slashing/)
    // One condition, whatever its number: the higher one stays, and it goes when the spell goes.
    const cond = async (add: string[], remove: string[] = []): Promise<string[]> => {
      await table.stage.step((id) => runStep(table, { type: 'condition', token: 'bandit-1', add, remove }, id))
      return table.scenes.findToken('bandit-1').conditions
    }
    expect(await cond(['Frightened 2', 'Enfeebled 1'])).toEqual(['Enfeebled 3', 'Frightened 2'])
    expect(await cond(['Frightened 3'])).toEqual(['Enfeebled 3', 'Frightened 3'])
    await put('bandit-1', { conditions: ['Enfeebled 3', 'Frightened 1'] })
    expect(await cond([], ['Frightened 3'])).toEqual(['Enfeebled 3'])
  })

  it('weapon traits, feats and the state both are in count by themselves', async () => {
    await open('pf2e-remaster')
    const on = (name: string, target: string): Promise<string> => table.stage.section(() => addStatus(table, { name, caster: 'mira', targets: [target] }))
    for (const id of ['bandit-1', 'bandit-2']) await put(id, { ac: 15, defences: 'none', hp: { current: 900, max: 900 } })
    await put('bandit-1', { cell: 'K10' })
    await put('mira', { cell: 'K11' })
    await put('hero', { cell: 'B2' })
    await put('bandit-2', { cell: 'L10' })
    let round = 1
    /** A fresh turn of Mira's: one attack after another with this weapon. */
    const turn = async (act: object, feats: string[], targets: string[], more: object = {}): Promise<string[]> => {
      await table.sheets.update('mira', (x) => ({ ...x, kind: 'companion', features: feats.map((f, i) => ({ id: `f${i}`, name: f.split(':')[0], text: f.split(':')[1] ?? '' })), actions: [{ id: 'a', name: 'Blade', attack: 30, damage: '2d6+3', damageType: 'slashing', ...act }] }) as unknown as typeof x)
      await table.combat.update(() => ({ next: { schemaVersion: 1, active: true, round: round++, turn: 0, entries: [{ id: 'm', name: 'Mira', init: 20, hidden: false, tokenId: 'mira' }] }, result: null }))
      const out: string[] = []
      for (const target of targets) out.push(await play({ type: 'attack', attacker: 'mira', target, no_reaction: true, ...more } as Step))
      return out
    }
    const [one, two] = ['bandit-1', 'bandit-2']
    const twice = async (notes: string, feats: string[] = [], targets = [one, two], more = {}): Promise<string> => (await turn({ notes }, feats, targets, more))[targets.length - 1]
    expect(await twice('Sweep, trip')).toMatch(/second attack -5.*sweep \+1/)
    expect(await twice('Sweep', [], [one, one])).not.toMatch(/sweep \+1/)
    expect(await twice('Backswing', [], [one, one])).not.toMatch(/backswing/)
    expect(await twice('Backswing', [], [one, one], { to_hit: '-60' })).toMatch(/backswing \+1/)
    expect(await twice('Forceful, sweep')).toMatch(/forceful \+2/)
    expect(await twice('Forceful', [], [one, one, one])).toMatch(/forceful \+4/)
    // An infusion may make it agile: it isn't until it does.
    expect(await twice('Weapon Infusion: add agile, sweep or reach.')).toMatch(/second attack -5/)
    expect(await twice('Agile, finesse')).toMatch(/second attack -4/)
    expect(await twice('Agile', ['Agile Grace'])).toMatch(/second attack -3, Agile Grace/)
    await on('Hunted prey', one)
    expect(await twice('', ["Hunter's Edge: Flurry"], [one, one])).toMatch(/second attack -3, Flurry/)
    expect(await twice('', ["Hunter's Edge: Precision: 1d8 extra"], [one])).toMatch(/1d8 \[[^.]*Precision edge|2d8 \[[^.]*Precision edge/)
    // Off-guard brings Sneak Attack with the right weapon; an ally behind the foe is enough with Gang Up.
    expect(await twice('Agile, finesse', ['Sneak Attack: 2d6 precision'], [one])).not.toMatch(/Sneak Attack/)
    await put(one, { conditions: ['Frightened 1'] })
    expect(await twice('Agile, finesse', ['Sneak Attack: 2d6 precision', 'Dread Striker'], [one])).toMatch(/off-guard \(Dread Striker\) -2.*Sneak Attack/)
    await put(one, { conditions: ['Prone'] })
    expect(await twice('Agile, backstabber', ['Sneak Attack: 2d6 precision'], [one])).toMatch(/Sneak Attack.*backstabber/)
    expect(await twice('Sweep', ['Sneak Attack: 2d6 precision'], [one])).not.toMatch(/Sneak Attack/)
    await put(one, { conditions: [] })
    await put('hero', { cell: 'J10' })
    const guard = (): string[] => acAgainst(table, table.scenes.findToken('mira'), table.scenes.findToken(one), false, null, 15).notes
    expect(guard()).toEqual([])
    await twice('', ['Gang Up'], [one])
    expect(guard()).toEqual(['off-guard (flanked with Hero) -2'])
    await put('hero', { cell: 'B2' })
    // A critical doubles all of it, also what lasts; the deadly die is added after.
    await table.sheets.update('mira', (x) => ({ ...x, actions: [{ id: 'a', name: 'Rapier', attack: 5, damage: '3d6+4', damageType: 'piercing', extraDamage: '2 fire + 1d6 persistent bleed', notes: 'Deadly d8, finesse' }] }) as unknown as typeof x)
    expect(playerParts(table, table.sheets.require('mira'), { kind: 'damage', id: 'a' }, true).map((p) => p.dice)).toEqual(['6d6+8+2d8', '4', '2d6'])
  })

  it('his own aimed attacks take the penalty as well, and show it', async () => {
    await open('pf2e-remaster')
    await put('bandit-1', { cell: 'K10', ac: 10, defences: 'none', hp: { current: 900, max: 900 } })
    await put('hero', { cell: 'K11' })
    await table.sheets.update('hero', (x) => ({ ...x, conditions: ['Frightened 1'], actions: [{ id: 'a', name: 'Sword', attack: 5, damage: '1d8+3', damageType: 'slashing', notes: 'Agile' }] }) as unknown as typeof x)
    await table.combat.update(() => ({ next: { schemaVersion: 1, active: true, round: 1, turn: 0, entries: [{ id: 'h', name: 'Hero', init: 20, hidden: false, tokenId: 'hero' }] }, result: null }))
    const mods = (): { mod: string; notes: string[] } => playerMods(table, table.sheets.require('hero'), 'a', table.scenes.findToken('hero'), table.scenes.findToken('bandit-1'))
    expect(mods()).toEqual({ mod: '-1', notes: ['conditions -1'] })
    await playerEffect(table, 'hero', 'a', 'bandit-1')
    await playerAttackRolled(table, 'hero', { item: 'a', total: 15, nat: 11 })
    expect(mods()).toEqual({ mod: '-4-1', notes: ['second attack -4', 'conditions -1'] })
    expect(attackPenalty(table, table.scenes.findToken('hero'), false).penalty).toBe(-5)
    // Bon Mot is no Strike: no penalty, and never held against the AC.
    await table.sheets.update('hero', (x) => ({ ...x, actions: [{ id: 'a', name: 'Bon Mot', attack: 13, range: '30 feet', notes: "Diplomacy +13 vs the foe's Will DC." }] }) as unknown as typeof x)
    expect(mods()).toEqual({ mod: '-1', notes: ['conditions -1'] })
    await playerEffect(table, 'hero', 'a', 'bandit-1')
    await playerAttackRolled(table, 'hero', { item: 'a', total: 15, nat: 3 })
    expect(undelivered()).toMatch(/doesn't know its Will DC/)
    expect(attackPenalty(table, table.scenes.findToken('hero'), false).penalty).toBe(-5)
  })
})

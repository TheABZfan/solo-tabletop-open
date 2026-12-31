import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { levelUpEidolon, levelUpView, loadClasses, playerLevelUp, previewLevelUp, writeClassFile } from '../../src/main/levelUpService'
import { closeEidolons, eidolonSetupView, setEidolon, setupEidolon, unlockEidolon, viewEidolon } from '../../src/main/eidolonService'
import { playerSheetAction, restPreview } from '../../src/main/sheetActions'
import { checkSheets } from '../../src/main/sheetCheckService'
import { isMultiStep, runMultiStep, runStep, type Step } from '../../src/main/steps'
import { addStatus, endStatusFull, statusesAtTurn, statusList } from '../../src/main/tableStatuses'
import { castSpell } from '../../src/main/tableSpells'
import { parseLook } from '../../src/shared/looks'
import type { Token } from '../../src/shared/scene'
import type { SheetInput } from '../../src/shared/sheet'
import type { EidolonRecord } from '../../src/shared/eidolonRules'
import { SYSTEMS, tempCampaign } from './helpers'

let dir: string
let cleanup: () => Promise<void>
let table: Table

const open = (): Promise<Table> => Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
const eid = () => table.sheets.require('stone')
const rec = (): EidolonRecord => eid().eidolon!
const A = (id: string, rank = 1) => ({ id, rank })

/** A level 4 Summoner and the Eidolon the GM wrote by hand for it. */
const master = {
  id: 'mage', name: 'Mage', kind: 'pc', subtitle: 'Level 4 Summoner', values: { level: 4, cha: 18, con: 14 }, hp: { current: 31, max: 31 },
  classes: [{ id: 'summoner', name: 'Summoner', level: 4, subclass: 'bond-of-the-bulwark', subclassName: 'Bond of the Bulwark' }],
  resources: [{ name: 'Bond Dice', current: 0, max: 3, reset: 'long', kind: 'feature', die: 'd8' }]
} as unknown as SheetInput
const byHand = {
  id: 'stone', name: 'Stone', kind: 'companion', subtitle: 'Level 4 Humanoid Eidolon · Bond of the Bulwark', tokenLook: 'grey',
  values: { level: 4, str: 14, dex: 14, con: 14, int: 10, wis: 12, cha: 10, ac: 17, prof_insight: 1, gp: 3 }, overrides: { passive_perception: 16 }, hp: { current: 20, max: 34 },
  actions: [{ name: 'Longsword', attack: 6, damage: '1d8+4' }],
  features: [{ name: 'Bond Speech' }, { name: 'Natural Armour and Sturdy' }, { name: 'Keen Senses' }, { name: 'Deflect' }, { name: 'Scar over the eye', text: 'From the bridge.' }],
  inventory: [{ name: 'Manifested longsword' }, { name: 'Manifested shield' }, { name: 'Belt pouch' }], notes: 'Hums at night.', tactics: 'Stands in doors.'
} as unknown as SheetInput

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await open()
  await table.sheets.create(master)
  await table.sheets.create(byHand)
  await loadClasses(table)
})
afterEach(async () => {
  await table.close()
  await cleanup()
})
const setUp = async (): Promise<void> => {
  const v = await eidolonSetupView(table, 'mage')
  await setupEidolon(table, { master: 'mage', sheet: 'stone', name: 'Stone', record: v.draft }, { who: 'player' })
}

describe('setting up an Eidolon sheet', () => {
  it('reads the hand-written sheet, keeps what is his, and one Undo brings the old one back', async () => {
    expect(table.sheetsView().sheets.find((s) => s.id === 'mage')?.wantsEidolon).toBe(true)
    const v = await eidolonSetupView(table, 'mage')
    expect(v.from).toEqual({ id: 'stone', name: 'Stone', numbers: [{ label: 'Max HP', value: '34' }, { label: 'AC', value: '17' }, { label: 'Speed', value: '30 ft.' }] })
    expect(v.problems).toEqual([])
    const old = structuredClone(eid())
    await setUp()
    const s = eid()
    expect(s.hp).toEqual({ current: 20, max: 34, temp: 0 })
    expect([s.tokenLook, s.notes, s.tactics, s.values.gp, s.inventory.length, s.overrides]).toEqual(['grey', 'Hums at night.', 'Stands in doors.', 3, 3, {}])
    expect(s.features.filter((f) => !f.auto).map((f) => f.name)).toEqual(['Scar over the eye'])
    expect(s.actions.map((a) => a.name)).toEqual(['Longsword', 'Fists'])
    expect(table.sheets.require('mage').resources[0].shortRegain).toBe('half')
    const view = table.sheetsView().sheets
    expect(view.find((x) => x.id === 'stone')).toMatchObject({ editable: true, layoutName: 'eidolon' })
    expect(view.find((x) => x.id === 'mage')?.wantsEidolon).toBeUndefined()
    await table.undoSheet()
    expect(eid()).toEqual(old)
  })
  it('makes a new one, and one for a stranger the GM runs', async () => {
    await table.sheets.update('stone', (s) => ({ ...s, subtitle: 'A golem' }))
    const v = await eidolonSetupView(table, 'mage')
    expect(v.from).toBeUndefined()
    const r = await setupEidolon(table, { master: 'mage', name: 'Ember', record: { form: 'bestial', aspects: [A('swift')] } }, { who: 'player' })
    expect(table.sheets.require(r.sheetId)).toMatchObject({ kind: 'companion', hp: { current: 30, max: 30 }, values: { speed: '50 ft.' } })
    const g = await setupEidolon(table, { name: 'Dread', record: { summoner: { level: 9, cha: 18, bond: 'bond-of-the-talon' }, form: 'aberrant' } }, { who: 'gm' })
    const dread = table.sheets.require(g.sheetId)
    expect([dread.kind, dread.hp.max, table.sheetsView().sheets.some((s) => s.id === dread.id)]).toEqual(['npc', 42, false])
  })
  it('refuses a set-up that breaks the rules, and another sheet of the GM', async () => {
    await expect(setupEidolon(table, { master: 'mage', name: 'X', record: { form: 'bestial', aspects: [A('sturdy', 2), A('swift'), A('climber')] } }, { who: 'player' })).rejects.toThrow('more than there are')
    await expect(setupEidolon(table, { master: 'mage', sheet: 'hero', name: 'X', record: { form: 'bestial' } }, { who: 'player' })).rejects.toThrow('run by the GM')
  })
})

describe('an Eidolon in play', () => {
  beforeEach(setUp)
  it('he runs its sheet: hit points, rolls and typed numbers; level and aspects are not typed', async () => {
    expect(await playerSheetAction(table, 'stone', { type: 'hp', change: -5 })).toEqual({ ok: true })
    expect(eid().hp.current).toBe(15)
    expect(await playerSheetAction(table, 'stone', { type: 'roll', what: { kind: 'attack', id: 'e-weapon' } })).toEqual({ ok: true })
    expect(await playerSheetAction(table, 'stone', { type: 'set', key: 'values.ac', value: 19 })).toEqual({ ok: true })
    expect(eid().values.ac).toBe(19)
    await playerSheetAction(table, 'stone', { type: 'set', key: 'values.ac', value: null })
    expect(eid().values.ac).toBe(17)
    expect((await playerSheetAction(table, 'stone', { type: 'set', key: 'values.level', value: 9 })).ok).toBe(false)
    expect((await playerSheetAction(table, 'stone', { type: 'list', list: 'features', op: 'remove', id: 'e-sturdy' })).ok).toBe(false)
  })
  it('changes aspects only after a Long Rest, until settled or a fight starts', async () => {
    const swap = (): EidolonRecord => ({ ...rec(), aspects: [A('bond-speech'), A('sturdy', 2), A('swift')] })
    await expect(setEidolon(table, 'stone', swap(), { who: 'player' })).rejects.toThrow('after a Long Rest')
    // Gear is his to change at any time.
    await setEidolon(table, 'stone', { ...rec(), shield: undefined }, { who: 'player' })
    expect(eid().values.ac).toBe(15)
    const p = restPreview(table, 'mage', 'long')
    expect(p.lines).toContain('Stone: its aspects can be changed')
    expect((await playerSheetAction(table, 'stone', { type: 'rest', rest: 'long' })).error).toContain('rests when Mage does')
    await playerSheetAction(table, 'mage', { type: 'rest', rest: 'long' })
    expect([eid().hp.current, rec().unlocked]).toEqual([34, true])
    const v = await viewEidolon(table, 'stone', swap())
    expect(v.stats.find((s) => s.label === 'Max HP')).toMatchObject({ before: '34', after: '38' })
    await expect(setEidolon(table, 'stone', { ...rec(), aspects: [A('sturdy', 2), A('swift'), A('climber')] }, { who: 'player' })).rejects.toThrow('more than there are')
    await setEidolon(table, 'stone', swap(), { who: 'player', done: true })
    expect([eid().hp.max, eid().values.speed, rec().unlocked]).toEqual([38, '40 ft.', undefined])
    expect(await table.events.takeForGm()).toMatch(/changed Stone: .*new aspect Swift.*gave up Natural Armour/)
    await unlockEidolon(table, 'stone', true)
    await closeEidolons(table)
    expect(rec().unlocked).toBeUndefined()
  })
  it('its hit challenges the creature by itself, once, until the start of its Summoner\'s turn or until it falls', async () => {
    const tokens = table.scene!.tokens
    const put = (id: string, x: Partial<Token>) => table.scenes.updateToken(id, (t) => ({ ...t, ...x }))
    await put('hero', { sheet: 'mage' })
    await put('mira', { sheet: 'stone', owner: 'player' })
    await put('bandit-1', { ac: 1, defences: 'none', hp: { current: 500, max: 500 } })
    expect(tokens.length).toBeGreaterThan(2)
    const run = (s: Step) => table.stage.section(() => runMultiStep(table, s as never))
    const hit: Step = { type: 'attack', attacker: 'mira', target: 'bandit-1', weapon: 'Longsword', hit: true, ignore_cover: true }
    const go = () => run(hit).catch(() => run(hit))
    const looks = () => table.view().scene!.tokens.find((t) => t.id === 'bandit-1')!.looks ?? []
    const on = () => statusList(table).filter((s) => s.name === 'Challenged')
    await go()
    await go()
    expect(on()).toHaveLength(1)
    expect(looks()).toEqual(['challenged:#c48aff:@mira'])
    expect(parseLook(looks()[0])).toEqual({ id: 'challenged', color: '#c48aff', by: 'mira' })
    // The Eidolon is not in the order: its Summoner's turn ends it, the bandit's does not.
    const entries = [{ id: 'a', name: 'Mage', tokenId: 'hero', initiative: 20 }, { id: 'b', name: 'Bandit', tokenId: 'bandit-1', initiative: 5 }]
    const at = (turn: number) => table.stage.section(() => statusesAtTurn(table, 'start', { active: true, round: 1, turn, entries } as never))
    await at(1)
    expect(on()).toHaveLength(1)
    await at(0)
    expect([on().length, looks()]).toEqual([0, []])
    // Banished: the challenge goes with it.
    await go()
    expect(on()).toHaveLength(1)
    await playerSheetAction(table, 'stone', { type: 'hp', change: -50 })
    await vi.waitFor(() => expect(on()).toHaveLength(0))
  })
  it("has no place of its own in the order: it acts on its Summoner's turn, whatever the GM asks for", async () => {
    await table.scenes.updateToken('hero', (t) => ({ ...t, sheet: 'mage' }))
    await table.scenes.updateToken('mira', (t) => ({ ...t, sheet: 'stone' }))
    await table.sheets.update('stone', (s) => ({ ...s, resources: [{ name: 'Parry', current: 0, max: 1, reset: 'turn' }] }) as never)
    const names = () => table.combat.current!.entries.map((e) => e.name)
    // By token or by name, before its Summoner or after.
    await table.initiativeStart([{ token: 'mira', init: 22 }, { token: 'hero', init: 15 }, { token: 'bandit-1', init: 18 }])
    expect(names()).toEqual([expect.stringMatching(/Bandit/), table.scenes.findToken('hero').name])
    expect(table.refillNotes.join(' ')).toMatch(/has no place of its own/)
    await expect(table.initiativeSet('Stone', { init: 3 })).rejects.toThrow(/acts on .* turn/)
    // What comes back each turn comes back on its Summoner's.
    expect(table.sheets.require('stone').resources[0].current).toBe(0)
    await table.initiativeNext()
    expect(table.sheets.require('stone').resources[0].current).toBe(1)
    // Its Summoner is not in this fight: then it needs a place.
    await table.initiativeStart([{ token: 'mira', init: 22 }, { token: 'bandit-1', init: 18 }])
    expect(names()).toHaveLength(2)
  })
  it('a challenged creature attacks anyone but the Eidolon with Disadvantage, whichever way the attack is rolled', async () => {
    const put = (id: string, x: Partial<Token>) => table.scenes.updateToken(id, (t) => ({ ...t, ...x }))
    await put('hero', { sheet: 'mage', ac: 1, cell: 'J9' })
    await put('mira', { sheet: 'stone', owner: 'player', cell: 'J11' })
    await put('bandit-1', { ac: 1, defences: 'none', cell: 'J10' })
    await table.sheets.update('mage', (s) => ({ ...s, defences: 'none' }))
    await table.sheets.update('stone', (s) => ({ ...s, defences: 'none' }))
    // The last attack roll on the table, after a step (sent again when it asks something first).
    const roll = async (s: Step): Promise<string> => {
      const go = () => table.stage.section(async () => (isMultiStep(s) ? runMultiStep(table, s) : table.stage.step((cue) => runStep(table, s, cue))))
      const before = table.view().rolls.length
      for (let i = 0; i < 3 && table.view().rolls.length === before; i++) await go().catch(() => undefined)
      const r = table.view().rolls.slice(before).find((x) => /d20/.test(x.formula))
      return `${r?.formula.replace(/\s/g, '')} ${r?.reason}`
    }
    const swing = (target: string, x = {}): Step => ({ type: 'attack', attacker: 'bandit-1', target, weapon: 'Club', attack_bonus: 3, damage: '1d4 bludgeoning', no_reaction: true, ...x }) as Step
    const spell = (x = {}): Step => ({ type: 'cast_spell', spell: 'Shocking Grasp', caster: 'bandit-1', target: 'hero', attack_bonus: 3, spend: false, ...x }) as Step
    const plain = (target: string, x = {}): Step => ({ type: 'roll', formula: '1d20+3', reason: 'Bite', attacker: 'bandit-1', target, ...x }) as Step
    expect(await roll(swing('hero'))).toMatch(/^1d20\+3 /)
    await table.stage.section(() => addStatus(table, { name: 'Challenged', caster: 'mira', targets: ['bandit-1'], look: 'challenged', until: 'start_of_caster_turn' }))
    const cases: [string, Step, RegExp][] = [
      ['attack on another', swing('hero'), /^2d20kl1\+3 .*with disadvantage, challenged by Mira/],
      ['attack on the Eidolon', swing('mira'), /^1d20\+3 /],
      ['the GM gives advantage', swing('hero', { mode: 'advantage' }), /^1d20\+3 .*challenged by/],
      ['the GM rules it normal', swing('hero', { mode: 'normal' }), /^1d20\+3 /],
      ['spell attack', spell(), /^2d20kl1\+3 .*challenged by Mira/],
      ['spell attack on the Eidolon', spell({ target: 'mira' }), /^1d20\+3 /],
      ['a roll step', plain('hero'), /^2d20kl1\+3 .*challenged by Mira/],
      ['a roll step with advantage', plain('hero', { mode: 'advantage' }), /^1d20\+3 .*cancels the advantage/],
      ['a roll step on the Eidolon', plain('mira'), /^1d20\+3 Bite$/]
    ]
    for (const [name, step, want] of cases) expect.soft(await roll(step), name).toMatch(want)

    // Given in the Summoner's name (by hand, or as the feature), it is still the Eidolon's; the same one again adds nothing.
    const list = () => statusList(table).filter((s) => s.look?.startsWith('challenged')).map((s) => [s.name, s.caster?.token])
    await table.stage.section(async () => {
      await endStatusFull(table, 'challenged', 'test')
      await addStatus(table, { name: 'Challenged', caster: 'hero', targets: ['bandit-1'], until: 'start_of_caster_turn' })
      expect(await addStatus(table, { name: 'Challenged', caster: 'mira', targets: ['bandit-1'] })).toMatch(/already/)
      expect(list()).toEqual([['Challenged', 'mira']])
      await endStatusFull(table, 'challenged', 'test')
      await castSpell(table, { spell: 'Challenge', caster: 'hero', target: 'bandit-1', spend: false })
    })
    expect(list()).toEqual([['Challenged', 'mira']])
    expect(await roll(swing('hero'))).toMatch(/^2d20kl1/)
  })
  it('Face Me: from level 7 the Eidolon strikes a challenged creature that goes for somebody else, and a hit turns that attack on it', async () => {
    const put = (id: string, x: Partial<Token>) => table.scenes.updateToken(id, (t) => ({ ...t, ...x }))
    await put('hero', { sheet: 'mage', ac: 1, cell: 'J9' })
    await put('mira', { sheet: 'stone', owner: 'player', cell: 'J11' })
    for (const [id, cell] of [['bandit-1', 'J10'], ['bandit-2', 'K10']]) await put(id, { ac: 1, defences: 'none', cell, hp: { current: 500, max: 500 } })
    await table.sheets.update('mage', (s) => ({ ...s, defences: 'none' }))
    await table.sheets.update('stone', (s) => ({ ...s, defences: 'none' }))
    const round = (n: number) => table.combat.update((c) => ({ next: { ...c, round: n }, result: null }))
    await table.initiativeStart([{ token: 'hero', init: 20 }, { token: 'bandit-1', init: 10 }, { token: 'bandit-2', init: 5 }])
    const challenge = (ids: string[]) => table.stage.section(() => addStatus(table, { name: 'Challenged', caster: 'mira', targets: ids, look: 'challenged' }))
    const rolls = async (s: Step): Promise<string[]> => {
      const n = table.view().rolls.length
      let got: string[] = []
      for (let i = 0; i < 3 && !got.length; i++) {
        await table.stage.section(async () => (isMultiStep(s) ? runMultiStep(table, s) : table.stage.step((cue) => runStep(table, s, cue)))).catch(() => undefined)
        got = table.view().rolls.slice(n).filter((r) => /d20/.test(r.formula)).map((r) => `${r.formula.replace(/\s/g, '')} ${r.reason}`)
      }
      return got
    }
    const swing = (by: string, x = {}): Step => ({ type: 'attack', attacker: by, target: 'hero', weapon: 'Club', attack_bonus: 3, damage: '1d4 bludgeoning', no_reaction: true, ...x }) as Step
    await challenge(['bandit-1', 'bandit-2'])
    // Below level 7 there is only the Disadvantage.
    expect(await rolls(swing('bandit-1'))).toEqual([expect.stringMatching(/^2d20kl1\+3 .*Club at/)])
    await table.sheets.update('mage', (s) => ({ ...s, values: { ...s.values, level: 7 }, classes: s.classes!.map((c) => ({ ...c, level: 7 })) }) as never)
    expect(eid().features.map((f) => f.name)).toContain('Face Me')
    // Struck first, then its swing goes at the Eidolon with no Disadvantage. Each creature by itself, once a round.
    const struck = [expect.stringMatching(/Longsword at Bandit/), expect.stringMatching(/^1d20\+3 .*Club at Mira/)]
    expect(await rolls(swing('bandit-1'))).toEqual(struck)
    expect(await rolls(swing('bandit-1'))).toEqual([expect.stringMatching(/^2d20kl1\+3 /)])
    expect(await rolls(swing('bandit-2'))).toEqual(struck)
    await round(2)
    expect(await rolls({ type: 'cast_spell', spell: 'Shocking Grasp', caster: 'bandit-1', target: 'hero', attack_bonus: 3, spend: false } as Step)).toEqual([expect.stringMatching(/Longsword at/), expect.stringMatching(/^1d20\+3 .*Shocking Grasp at Mira/)])
    // A miss leaves the attack where it was; so does an Eidolon that can't reach it, or one attacked itself.
    await round(3)
    await put('bandit-1', { ac: 40 })
    expect(await rolls(swing('bandit-1'))).toEqual([expect.stringMatching(/Longsword at/), expect.stringMatching(/^2d20kl1\+3 .*with disadvantage/)])
    await round(4)
    expect(await rolls(swing('bandit-1', { target: 'mira' }))).toEqual([expect.stringMatching(/Club at Mira/)])
    await put('mira', { cell: 'J13' })
    expect(await rolls(swing('bandit-1'))).toHaveLength(1)
    // It falls to the strike: its attack never comes.
    await put('mira', { cell: 'J11' })
    await put('bandit-1', { ac: 1, hp: { current: 1, max: 500 } })
    expect(await rolls(swing('bandit-1'))).toEqual([expect.stringMatching(/Longsword at/)])
  })
  it('a fallen Eidolon comes back with half on a Short Rest, unless he leaves it', async () => {
    await playerSheetAction(table, 'stone', { type: 'hp', change: -50 })
    await playerSheetAction(table, 'mage', { type: 'rest', rest: 'short', recall: false })
    expect(eid().hp.current).toBe(0)
    await table.sheets.update('mage', (s) => ({ ...s, resources: s.resources.map((r) => ({ ...r, current: 0 })) }))
    await playerSheetAction(table, 'mage', { type: 'rest', rest: 'short' })
    expect(eid().hp.current).toBe(17)
    // Half of 3 Bond Dice, rounded up.
    expect(table.sheets.require('mage').resources[0].current).toBe(2)
    await table.undoSheet()
    expect([eid().hp.current, table.sheets.require('mage').resources[0].current]).toEqual([0, 0])
  })
  it("the GM's own change of the Summoner reaches the Eidolon", async () => {
    await table.sheets.update('mage', (s) => ({ ...s, values: { ...s.values, cha: 20 } }))
    expect(eid().values.summoner_mod).toBe(5)
  })
  it('levels with its Summoner: new points only, both sheets in one Undo', async () => {
    const v = await levelUpView(table, 'mage', { classId: 'summoner' })
    const picks = Object.fromEntries(v.choices!.map((c) => [c.key, (c.from ?? []).slice(0, c.count)])) as Record<string, string[]>
    const req = { classId: 'summoner', hp: { mode: 'fixed' as const }, picks }
    const e = (await levelUpEidolon(table, null, 'mage', req))!
    expect(e.stats.filter((s) => s.before !== s.after).map((s) => [s.label, s.before, s.after])).toEqual(expect.arrayContaining([['Max HP', '34', '41'], ['AC', '17', '18'], ['Attack', '+6', '+7'], ['Attacks', '1', '2'], ['Save DC', '14', '15']]))
    expect(e.points).toEqual({ regular: { have: 4, used: 3 }, utility: { have: 2, used: 1 } })
    await expect(playerLevelUp(table, null, 'mage', { ...req, eidolon: { ...rec(), aspects: [A('sturdy', 2)] } })).rejects.toThrow('now you only add')
    expect(table.sheets.require('mage').values.level).toBe(4)
    const next = { ...req, eidolon: { ...rec(), aspects: [...rec().aspects.map((a) => (a.id === 'sturdy' ? A('sturdy', 2) : a)), A('empathic-bond')] } }
    expect((await previewLevelUp(table, null, 'mage', next)).eidolon).toEqual(expect.arrayContaining(['Stone: new aspect Empathic Bond', 'Stone: Max HP 34 → 46']))
    await playerLevelUp(table, null, 'mage', next)
    expect(eid()).toMatchObject({ hp: { current: 32, max: 46 }, values: { level: 5, ac: 18 }, subtitle: 'Level 5 Humanoid Eidolon · Bond of the Bulwark' })
    await table.undoSheet()
    expect(eid()).toMatchObject({ hp: { current: 20, max: 34 }, values: { level: 4, ac: 17 } })
    expect(rec().aspects.some((a) => a.id === 'empathic-bond')).toBe(false)
    expect(table.sheets.require('mage').values.level).toBe(4)
  })
  it("a campaign's own rules reach an Eidolon in play, and what no longer fits is told", async () => {
    const pack = { schemaVersion: 1, id: 'war-eidolons', name: 'War Eidolons', kind: 'eidolon', parent: 'summoner', aspects: [{ id: 'sturdy', effects: { hpPerLevel: 3 } }, { id: 'keen-senses', level: 9 }] }
    expect((await writeClassFile(table, 'campaign', pack)).problems).toEqual([])
    expect(eid().hp.max).toBe(42)
    const [c] = await checkSheets(table, ['stone'])
    expect(c.findings.map((f) => f.text)).toEqual(['Keen Senses: needs Summoner level 9.'])
    // The aspect stays his until he changes it, and what no longer fits doesn't block other changes.
    await setEidolon(table, 'stone', { ...rec(), attackName: 'Gauntlets' }, { who: 'player' })
    expect(rec().aspects.some((a) => a.id === 'keen-senses')).toBe(true)
    await expect(writeClassFile(table, 'campaign', { ...pack, parent: 'wizard' })).rejects.toThrow("isn't a class with an Eidolon")
  })
  it('a new version of the class file is taken up when the campaign opens', async () => {
    await table.close()
    const file = path.join(dir, 'classes', 'summoner.json')
    const cls = JSON.parse(await readFile(path.join(SYSTEMS, 'dnd5e-2024', 'classes', 'books', 'summoner.json'), 'utf8'))
    cls.eidolon.hpBase = 16
    await (await import('node:fs/promises')).mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, JSON.stringify(cls))
    table = await open()
    expect(eid().hp).toMatchObject({ max: 44, current: 30 })
  })
})

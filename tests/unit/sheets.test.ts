import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CalcError, evalNode, parseCalc } from '../../src/shared/calc'
import { SystemSheetSchema, diceFrom, evalFormula, makeCalc, sheetView, type Sheet, type SystemSheet } from '../../src/shared/sheet'
import { applyHp, applyPatches, cast, castOptions, describePatches, diffSheets, listOp, rest, setKey, spend } from '../../src/shared/sheetOps'
import { critDice, findNamedRoll, rollSpec } from '../../src/shared/sheetRolls'
import { parseNpcNotes, setNpcNotes } from '../../src/shared/notes'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playerSheetAction } from '../../src/main/sheetActions'
import { checkStep, runStep, type Step } from '../../src/main/steps'
import { RulesLibrary } from '../../src/main/rules'
import { Stage, type Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import { RULES_FIXTURE, SYSTEMS, tempCampaign, waitFor } from './helpers'

let sys: SystemSheet
let dir: string
let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  sys = SystemSheetSchema.parse(JSON.parse(await readFile(path.join(SYSTEMS, 'dnd5e-2024', 'sheet.schema.json'), 'utf8')))
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS, stage: { gapMs: 0 } })
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

const hero = (): Sheet => table.sheets.find('hero')!
const mira = (): Sheet => table.sheets.find('mira')!
const act = (id: string, a: unknown) => playerSheetAction(table, id, a)
const play = (step: Step): Promise<string> => {
  checkStep(table, step)
  return table.stage.single((id) => runStep(table, step, id))
}

describe('calculator', () => {
  it('works out formulas with names, brackets and functions (and 2 more)', () => {
    // works out formulas with names, brackets and functions
    {
      const get = (n: string): number => ({ dex: 17, prof: 2 })[n] ?? 0
      expect(evalNode(parseCalc('floor((dex - 10) / 2) + prof'), get)).toBe(5)
      expect(evalNode(parseCalc('max(10, floor(23 / 2))'), get)).toBe(11)
      expect(evalNode(parseCalc('-dex + 2 * 3'), get)).toBe(-11)
    }

    // refuses anything that is not a formula, without running it
    for (const bad of ['process.exit(1)', 'require("fs")', 'a; b', 'x = 1', '`x`', 'constructor(1)', '1 +', '((1)']) {
      expect(() => parseCalc(bad)).toThrow(CalcError)
    }

    // every formula in the 5e schema works, with no loops
    {
      const calc = makeCalc({ values: {}, overrides: {} }, sys)
      for (const k of Object.keys(sys.computed)) calc.num(k)
      expect(calc.problems).toEqual([])
    }
  })
})

describe('the 5e (2024 rules) sheet', () => {
  it('works out the demo Ranger (and 3 more)', () => {
    // works out the demo Ranger
    {
      const v = sheetView(hero(), sys)
      expect(v.calc).toMatchObject({ dex_mod: 3, prof: 2, skill_stealth: 7, skill_perception: 4, passive_perception: 14, spell_dc: 12, spell_attack: 4, dex_save: 5, con_save: 2, initiative: 3 })
      expect(v.attackBonus).toMatchObject({ longbow: 7, shortsword: 5 })
      expect(v.editable).toBe(true)
    }

    // an override replaces the worked-out number, and Reset brings it back
    {
      let s = setKey(hero(), sys, 'overrides.skill_stealth', 9)
      expect(makeCalc(s, sys).num('skill_stealth')).toBe(9)
      s = setKey(s, sys, 'overrides.skill_stealth', null)
      expect(makeCalc(s, sys).num('skill_stealth')).toBe(7)
      expect(() => setKey(hero(), sys, 'values.skill_stealth', 3)).toThrow(/worked out/)
    }

    // turns dice templates into dice notation
    {
      const calc = makeCalc({ values: { dex: 8 }, overrides: {} }, sys)
      expect(diceFrom('1d8+{dex_mod}', calc)).toBe('1d8-1')
      expect(diceFrom('1d20+{dex_mod + 1}', calc)).toBe('1d20')
      expect(critDice('1d8+3')).toBe('2d8+3')
      expect(critDice('2d6+1d4+2')).toBe('4d6+2d4+2')
      expect(evalFormula('dex_mod + prof', calc)).toBe(1)
    }

    // finds rolls by name for the GM
    expect(rollSpec(mira(), sys, findNamedRoll(mira(), sys, 'Stealth')).formula).toBe('1d20+6')
    expect(rollSpec(mira(), sys, findNamedRoll(mira(), sys, 'Dex save')).formula).toBe('1d20+2')
    expect(rollSpec(mira(), sys, findNamedRoll(mira(), sys, 'Longbow'))).toMatchObject({ formula: '1d20+4', ammo: 'arrows' })
    expect(rollSpec(mira(), sys, findNamedRoll(mira(), sys, 'Longbow damage')).formula).toBe('1d8+2')
    expect(() => findNamedRoll(mira(), sys, 'Fireball')).toThrow(/no roll called/)
  })
})

describe('spending, casting, HP and rests', () => {
  it('spending never blocks: it stops at 0 (and 5 more)', () => {
    // spending never blocks: it stops at 0
    {
      let s = hero()
      for (let i = 0; i < 4; i++) s = spend(s, 'slots-1', 1).sheet
      expect(s.resources.find((r) => r.id === 'slots-1')!.current).toBe(0)
      expect(spend(s, 'slots-1', 1).text).toMatch(/not enough/)
      expect(spend(s, 'Level 1 slots', -1).sheet.resources[0].current).toBe(1)
    }

    // casting uses free uses, then slots, and starts concentration
    {
      const opts = castOptions(hero(), hero().spells.find((x) => x.id === 'hunters-mark')!)
      expect(opts.map((o) => o.id)).toEqual(['free', 'slots-1', null])
      let r = cast(hero(), "Hunter's Mark", 'free')
      expect(r.sheet.resources.find((x) => x.id === 'favored-enemy')!.current).toBe(1)
      expect(r.sheet.concentration).toBe("Hunter's Mark")
      r = cast(r.sheet, 'Ensnaring Strike', 'slots-1')
      expect(r.dropped).toBe("Hunter's Mark")
      expect(r.sheet.concentration).toBe('Ensnaring Strike')
      expect(r.sheet.resources.find((x) => x.id === 'slots-1')!.current).toBe(2)
    }

    // temp HP soaks damage, and damage while concentrating asks for a save
    {
      let s = setKey(hero(), sys, 'hp.temp', 5)
      s = setKey(s, sys, 'concentration', "Hunter's Mark")
      const r = applyHp(s, -24, sys)
      expect(r.sheet.hp).toMatchObject({ current: 9, temp: 0 })
      expect(r.concentrationDc).toBe(12)
      expect(applyHp(r.sheet, -3, sys).concentrationDc).toBe(10)
      expect(applyHp(r.sheet, 100, sys).sheet.hp.current).toBe(28)
      // Healed from 0 HP: the death saves start afresh.
      const down = { ...s, hp: { ...s.hp, current: 0, temp: 0 }, values: { ...s.values, death_fail: 2 } }
      expect([applyHp(down, 3, sys), applyHp(down, -3, sys)].map((x) => x.sheet.values.death_fail)).toEqual([0, 2])
    }

    // a long rest brings back what the 2024 rules say
    {
      let s = spend(hero(), 'slots-1', 2).sheet
      s = spend(s, 'hit-dice', 2).sheet
      s = spend(s, 'arrows', 5).sheet
      s = applyHp(s, -10, sys).sheet
      s = setKey(s, sys, 'hp.temp', 4)
      s = setKey(s, sys, 'values.exhaustion', 2)
      const r = rest(s, sys, 'long')
      const res = (id: string): number => r.sheet.resources.find((x) => x.id === id)!.current
      expect(res('slots-1')).toBe(3)
      expect(res('hit-dice')).toBe(3)
      expect(res('arrows')).toBe(15)
      expect(r.sheet.hp).toMatchObject({ current: 28, temp: 0 })
      expect(r.sheet.values.exhaustion).toBe(1)
      expect(r.lines.join('\n')).toMatch(/Exhaustion 2 → 1/)
    }

    // a short rest spends hit dice and heals, and resets only short-rest things
    {
      let s = applyHp(hero(), -20, sys).sheet
      s = spend(s, 'slots-1', 1).sheet
      const r = rest(s, sys, 'short', { healed: 9, spentDice: { 'hit-dice': 1 } })
      expect(r.sheet.hp.current).toBe(17)
      expect(r.sheet.resources.find((x) => x.id === 'hit-dice')!.current).toBe(2)
      expect(r.sheet.resources.find((x) => x.id === 'slots-1')!.current).toBe(2)
    }

    // differences describe themselves and can be undone
    {
      const a = hero()
      let b = setKey(a, sys, 'values.str', 15)
      b = listOp(b, 'inventory', 'add', undefined, { name: 'Rope', qty: 2 })
      b = listOp(b, 'inventory', 'remove', 'Quiver')
      b = spend(b, 'arrows', 1).sheet
      const patches = diffSheets(a, b)
      const words = describePatches(patches, sys)
      expect(words).toEqual(expect.arrayContaining(['Strength 12 → 15', 'added Rope ×2 to inventory', 'removed Quiver from inventory', 'Arrows 20/20 → 19/20']))
      const back = applyPatches(b, patches, 'before')
      expect(diffSheets(a, back)).toEqual([])
      expect(back.inventory.map((i) => i.id)).toEqual(a.inventory.map((i) => i.id))
    }
  })
})

describe('The player and the sheets', () => {
  it('the window gets shown sheets only, never GM notes', () => {
    const v = table.sheetsView()
    expect(v.sheets.map((s) => s.id)).toEqual(['hero', 'mira'])
    expect(JSON.stringify(v)).not.toContain('gmNotes')
    expect(JSON.stringify(v)).not.toContain('Dellan a favour she hasn')
    expect(JSON.stringify(v)).not.toContain('Vessa')
    expect(v.sheets.find((s) => s.id === 'mira')!.editable).toBe(false)
  })

  it('companion sheets are read-only for the player; hidden ones are not there at all', async () => {
    expect(await act('mira', { type: 'hp', change: -3 })).toMatchObject({ ok: false, error: expect.stringMatching(/run by the GM/) })
    expect(await act('bandit-captain', { type: 'hp', change: -3 })).toMatchObject({ ok: false, error: 'That sheet is not available.' })
    expect(await act('hero', { type: 'set', key: 'gmNotes', value: 'x' })).toMatchObject({ ok: false })
    expect(await act('hero', { type: 'nonsense' })).toMatchObject({ ok: false })
    expect(mira().hp.current).toBe(16)
  })

  it('a click on an attack rolls it and spends an arrow; the GM hears about both', async () => {
    expect(await act('hero', { type: 'roll', what: { kind: 'attack', id: 'longbow' }, mode: 'advantage' })).toEqual({ ok: true })
    expect(hero().resources.find((r) => r.id === 'arrows')!.current).toBe(19)
    const ev = table.events.history(5).map((e) => e.text).join('\n')
    expect(ev).toMatch(/The player rolled 2d20kh1\+7 for Hero: Longbow attack with advantage/)
    expect(ev).toMatch(/Hero spends 1 × Arrows \(19\/20 left\)/)
  })

  it('casting from the sheet, then Undo', async () => {
    expect(await act('hero', { type: 'cast', spell: 'hunters-mark', using: 'slots-1' })).toEqual({ ok: true })
    expect(hero().concentration).toBe("Hunter's Mark")
    expect(hero().resources[0].current).toBe(2)
    expect(table.sheetsView().undo).toMatch(/casts Hunter's Mark/)
    expect(await act('hero', { type: 'undo' })).toEqual({ ok: true })
    expect(hero().resources[0].current).toBe(3)
    expect(hero().concentration ?? null).toBeNull()
    expect(table.events.history(1)[0].text).toMatch(/pressed Undo/)
  })

  it('a short rest rolls hit dice with the physics dice', async () => {
    await act('hero', { type: 'hp', change: -20 })
    expect(await act('hero', { type: 'rest', rest: 'short', hitDice: { 'hit-dice': 2 } })).toEqual({ ok: true })
    const s = hero()
    expect(s.resources.find((r) => r.id === 'hit-dice')!.current).toBe(1)
    expect(s.hp.current).toBeGreaterThanOrEqual(8 + 2 + 2 * 2)
    const roll = (await readFile(path.join(dir, 'logs', 'dice.jsonl'), 'utf8')).trim().split('\n').pop()!
    expect(JSON.parse(roll)).toMatchObject({ formula: '2d10', who: 'player', reason: 'Hero: 2 hit dice (d10)' })
    // Undo a whole rest.
    await act('hero', { type: 'undo' })
    expect(hero().hp.current).toBe(8)
  })

  it('damage while concentrating offers the save, and rolling it clears the offer', async () => {
    await act('hero', { type: 'concentration', spell: "Hunter's Mark" })
    await act('hero', { type: 'hp', change: -6 })
    expect(table.sheetsView().sheets[0].concentrationCheck).toBe(10)
    await act('hero', { type: 'roll', what: { kind: 'concentration' } })
    expect(table.sheetsView().sheets[0].concentrationCheck).toBeUndefined()
  })

  it('Heroic Inspiration stacks, and never goes below 0', async () => {
    await act('hero', { type: 'set', key: 'values.heroic_inspiration', value: 3 })
    expect(hero().values.heroic_inspiration).toBe(3)
    await act('hero', { type: 'set', key: 'values.heroic_inspiration', value: -2 })
    expect(hero().values.heroic_inspiration).toBe(0)
    // An old true/false value still counts.
    expect(setKey(hero(), sys, 'values.heroic_inspiration', true).values.heroic_inspiration).toBe(1)
    expect(table.events.history(2)[0].text).toBe("The player updated Hero's sheet: Heroic Inspiration 1 → 3.")
  })

  it('turn and combat resources come back from the initiative tracker', async () => {
    await act('hero', { type: 'list', list: 'resources', op: 'add', item: { name: 'Battle Focus', current: 0, max: 1, reset: 'turn', kind: 'feature' } })
    await act('hero', { type: 'list', list: 'resources', op: 'add', item: { name: 'Opening Gambit', current: 0, max: 2, reset: 'combat', kind: 'feature' } })
    await table.sheets.update('mira', (s) => ({ ...s, resources: [...s.resources, { id: 'quick-shot', name: 'Quick Shot', current: 0, max: 1, reset: 'turn', kind: 'feature' }] }))
    const r = (s: Sheet, id: string): number => s.resources.find((x) => x.id === id)!.current
    await table.initiativeStart([
      { token: 'Hero', init: 20 },
      { token: 'Mira', init: 10 }
    ])
    // Start of combat: both get "combat" uses back; Hero's turn starts first.
    expect(r(hero(), 'opening-gambit')).toBe(2)
    expect(r(hero(), 'battle-focus')).toBe(1)
    expect(r(mira(), 'quick-shot')).toBe(0)
    const step = await play({ type: 'next_turn' })
    expect(step).toMatch(/Now it's Mira's turn\. Start of Mira's turn: Mira's Quick Shot back to 1\./)
    expect(r(mira(), 'quick-shot')).toBe(1)
    expect(table.log.recent(5).map((l) => l.text)).toContain("Mira's turn. Mira's Quick Shot back to 1.")
    // The player spends his, presses Next turn: it comes back when his turn comes round again.
    await act('hero', { type: 'resource', id: 'battle-focus', delta: -1 })
    expect(r(hero(), 'battle-focus')).toBe(0)
    await table.playerInitiative({ type: 'next' })
    expect(r(hero(), 'battle-focus')).toBe(1)
    expect(table.refillNotes.join('\n')).toMatch(/Start of Hero's turn: Hero's Battle Focus back to 1\./)
  })

  it('typing in a box sends one event', async () => {
    await act('hero', { type: 'set', key: 'notes', value: 'Owe Tobin 5 gp' })
    await act('hero', { type: 'set', key: 'values.str', value: 13 })
    const ev = table.events.history(5).map((e) => e.text)
    expect(ev).toEqual(['The player updated Hero\'s sheet: edited the notes.', 'The player updated Hero\'s sheet: Strength 12 → 13.'])
  })

  it('the linked token shows the sheet\'s HP, both ways', async () => {
    const tok = (): { hp?: { current: number } } => table.view().scene!.tokens.find((t) => t.id === 'hero')!
    await act('hero', { type: 'hp', change: -5 })
    expect(tok().hp?.current).toBe(23)
    await play({ type: 'hp', token: 'Hero', change: -3, damage_type: 'slashing' })
    expect(hero().hp.current).toBe(20)
    expect(tok().hp?.current).toBe(20)
    await play({ type: 'condition', token: 'Hero', add: ['Prone'] })
    expect(hero().conditions).toEqual(['Prone'])
    // The file on disk is the source of truth.
    const file = JSON.parse(await readFile(path.join(dir, 'sheets', 'hero.json'), 'utf8'))
    expect(file.hp.current).toBe(20)
  })

  it('a broken sheet file keeps the last good version and is reported', async () => {
    await table.sheets.watch()
    await writeFile(path.join(dir, 'sheets', 'mira.json'), '{ "schemaVersion": 1, "id": "mira", "name": "Mira", "hp": { "current": -4 } }')
    await waitFor(() => table.problems().some((p) => p.includes('mira.json')))
    expect(mira().hp.current).toBe(16)
  })
})

describe('GM sheet steps play through the stage', () => {
  function fakeWindow(): { shown: StageCue[]; presenter: Presenter; attach: (s: Stage) => void } {
    const shown: StageCue[] = []
    let stage: Stage | null = null
    return {
      shown,
      presenter: {
        visible: () => true,
        show: (cue) => {
          shown.push(cue)
          setTimeout(() => stage?.ack(cue.id), 5)
        }
      },
      attach: (s) => (stage = s)
    }
  }

  it('spend, rest and sheet rolls show as steps and are logged in order', async () => {
    const w = fakeWindow()
    table.stage.setPresenter(w.presenter)
    w.attach(table.stage)
    const r1 = await play({ type: 'spend', sheet: 'mira', resource: 'Arrows', amount: 2 })
    expect(r1).toMatch(/Mira spends 2 × Arrows \(18\/20 left\)/)
    await play({ type: 'hp', sheet: 'mira', change: -5 })
    const r3 = await play({ type: 'rest', sheet: 'mira', rest: 'short', hit_dice: 1 })
    expect(r3).toMatch(/Mira finishes a short rest/)
    expect(mira().resources.find((x) => x.id === 'hit-dice')!.current).toBe(2)
    expect(w.shown.map((c) => c.kind)).toEqual(['sheet', 'hp', 'sheet'])
    const log = table.log.recent(10).map((l) => l.text)
    expect(log[0]).toMatch(/^Mira spends 2 × Arrows/)
    expect(log[1]).toMatch(/^Mira takes 5 damage \(11\/16 HP\)/)
  })

  it('changes to a hidden sheet are secret', async () => {
    const w = fakeWindow()
    table.stage.setPresenter(w.presenter)
    w.attach(table.stage)
    const r = await play({ type: 'hp', sheet: 'bandit-captain', change: -10 })
    expect(r).toMatch(/hidden from the player/)
    expect(w.shown).toEqual([])
    expect(table.log.recent(5)).toEqual([])
    expect(table.sheets.find('bandit-captain')!.hp.current).toBe(42)
  })

  it('a roll from a sheet uses its bonus and spends ammunition', async () => {
    const r = await play({ type: 'roll', sheet: 'mira', check: 'Longbow' })
    expect(r).toMatch(/^Rolled \(Mira: Longbow attack\): 1d20 \[\d+\] \+ 4 = \d+ \(Arrows: 19\/20 left\)/)
  })

  it('a bad sheet step is refused before anything plays', () => {
    expect(() => checkStep(table, { type: 'spend', sheet: 'mira', slot_level: 3 })).toThrow(/no level 3 spell slots/)
    expect(() => checkStep(table, { type: 'rest', sheet: 'nobody', rest: 'long' })).toThrow(/no sheet "nobody"/)
    expect(() => checkStep(table, { type: 'roll', sheet: 'mira' })).toThrow(/both sheet and check/)
  })
})

describe('NPC notes', () => {
  it('reads the Notes section and the old Player notes section', () => {
    const body = 'About her.\n\n## Notes\n\n- **GM:** Lied about the caravan.\n- **The player:** Owes Dellan.\n\n## Player notes\n\nLikes apples.\nHates boats.'
    expect(parseNpcNotes(body)).toEqual([
      { by: 'gm', text: 'Lied about the caravan.' },
      { by: 'player', text: 'Owes Dellan.' },
      { by: 'player', text: 'Likes apples.' },
      { by: 'player', text: 'Hates boats.' }
    ])
    const out = setNpcNotes(body, parseNpcNotes(body), 'The player')
    expect(out).not.toContain('Player notes')
    expect(out).toContain('- **The player:** Hates boats.')
    expect(parseNpcNotes(out)).toHaveLength(4)
  })

  it('The player and the GM both add, change and delete notes', async () => {
    let r = await table.notes.playerNpcNote('mira', { action: 'add', text: 'Owes Dellan a favour' })
    expect(r.event?.text).toBe('The player added a note: "Owes Dellan a favour" on Mira\'s NPC card.')
    await table.notes.editNpcNotes('mira', 'gm', { action: 'add', text: 'Fears deep water' })
    let notes = table.notes.findCard('mira')!.notes
    expect(notes.map((n) => n.by)).toEqual(['gm', 'player', 'gm'])
    // The player edits the GM's note; the check text must still match.
    r = await table.notes.playerNpcNote('mira', { action: 'edit', index: 2, text: 'Fears the sea', was: 'Fears deep water' })
    expect(r.result.ok).toBe(true)
    r = await table.notes.playerNpcNote('mira', { action: 'delete', index: 0, was: 'not this one' })
    expect(r.result.ok).toBe(false)
    notes = table.notes.findCard('mira')!.notes
    expect(notes.map((n) => n.text)).toEqual(['Travelling with you since the coast road.', 'Owes Dellan a favour', 'Fears the sea'])
    const file = await readFile(path.join(dir, 'npcs', 'mira.md'), 'utf8')
    expect(file).toContain('## Notes\n\n- **GM:** Travelling with you since the coast road.\n- **The player:** Owes Dellan a favour\n- **The player:** Fears the sea')
    expect(table.notes.findCard('mira')!.body).not.toContain('## Notes')
  })
})

describe('rules library', () => {
  it('finds entries, prefers SRD text, and reads only inside srd/', async () => {
    const lib = (await RulesLibrary.open(RULES_FIXTURE))!
    expect((await lib.find('glimmer'))[0]).toMatchObject({ name: 'Glimmer Bolt', book: 'SRD' })
    const look = await lib.lookup('Glimmer Bolt')
    expect(look).toMatchObject({ book: 'SRD', kind: 'spell' })
    expect(look!.text).toContain('A made-up spell')
    const outside = await lib.lookup('Mist Ward')
    expect(outside).toMatchObject({ book: 'XGE', page: 'XGE p.160' })
    expect(outside!.text).toBeUndefined()
    expect(await lib.readSrd('srd/../secret.md')).toBeNull()
    expect(await lib.readSrd('../secret.md')).toBeNull()
    expect(await lib.readSrd(path.join(RULES_FIXTURE, 'secret.md'))).toBeNull()
    expect(await lib.lookup('Sneaky')).toMatchObject({ name: 'Sneaky' })
    expect((await lib.lookup('Sneaky'))!.text).toBeUndefined()
  })

  it('fills in spell details', async () => {
    const lib = (await RulesLibrary.open(RULES_FIXTURE))!
    expect(await lib.spellInfo('glimmer bolt')).toMatchObject({ name: 'Glimmer Bolt', level: 1, school: 'Evocation', range: '60 feet', concentration: true, ritual: false })
    expect(await lib.spellInfo('Mist Ward')).toMatchObject({ level: 2, concentration: true, book: 'XGE' })
    expect(await RulesLibrary.open(path.join(RULES_FIXTURE, 'nope'))).toBeNull()
  })
})

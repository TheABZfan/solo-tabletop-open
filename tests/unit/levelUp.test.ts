import { beforeAll, describe, expect, it } from 'vitest'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { SheetSchema, SystemSheetSchema, makeCalc, withIds, type Sheet, type SystemSheet } from '../../src/shared/sheet'
import { FULL_SLOTS, guessClasses, slotsFor, type ClassFile } from '../../src/shared/classes'
import { LevelUpError, applyLevelUp, classLibrary, levelUpOptions, type ClassLibrary, type LevelUpOptions, type Pick } from '../../src/shared/levelUp'
import { SYSTEMS } from './helpers'

let sys: SystemSheet
let lib: ClassLibrary
let files: { file: string; json: unknown }[]

beforeAll(async () => {
  sys = SystemSheetSchema.parse(JSON.parse(await readFile(path.join(SYSTEMS, 'dnd5e-2024', 'sheet.schema.json'), 'utf8')))
  files = []
  for (const sub of ['srd', 'books']) {
    const dir = path.join(SYSTEMS, 'dnd5e-2024', 'classes', sub)
    for (const f of await readdir(dir)) if (f.endsWith('.json')) files.push({ file: `${sub}/${f}`, json: JSON.parse(await readFile(path.join(dir, f), 'utf8')) })
  }
  // A made-up third-caster subclass: the free rules have none.
  files.push({ file: 'campaign/hedge-blade.json', json: JSON.parse(await readFile(path.join(__dirname, 'fixtures', 'hedge-blade.json'), 'utf8')) })
  lib = classLibrary(files)
})

const sheetOf = (o: Record<string, unknown> & { values: Record<string, number | string> }): Sheet =>
  withIds(SheetSchema.parse({ schemaVersion: 1, id: 'pc', name: 'Test', kind: 'pc', hp: { current: 10, max: 10, temp: 0 }, ...o }))

/** Pick something valid for every choice, so a class can be levelled from 1 to 20 by machine. */
function autoPicks(o: LevelUpOptions, s: Sheet): Record<string, Pick> {
  const picks: Record<string, Pick> = {}
  let n = 0
  for (const c of o.choices ?? []) {
    const count = c.count ?? 1
    switch (c.kind) {
      case 'subclass':
        picks[c.key] = [c.subclasses![0].id]
        break
      case 'asi': {
        const a = (['con', 'wis', 'cha', 'int', 'dex', 'str'] as const).find((k) => Number(s.values[k] ?? 10) <= 18) ?? 'con'
        picks[c.key] = { asi: { [a]: 2 } }
        break
      }
      case 'feat':
        picks[c.key] = { feat: `${c.featCategory ?? 'Some'} feat ${++n}` }
        break
      case 'skill':
      case 'expertise':
        if ((c.skills ?? []).length < count) {
          if (!c.optional) picks[c.key] = (c.skills ?? []).slice(0, count)
        } else picks[c.key] = c.skills!.slice(0, count)
        break
      case 'option': {
        const names = c.options?.length ? c.options.map((x) => x.name) : c.from?.length ? c.from : Array.from({ length: count }, () => `${c.tag ?? 'Option'} ${++n}`)
        picks[c.key] = names.slice(0, count)
        break
      }
      case 'spell':
      case 'cantrip':
        picks[c.key] = c.from?.length ? c.from.slice(0, count) : Array.from({ length: count }, () => `${c.kind} ${++n}`)
        break
      default:
        picks[c.key] = Array.from({ length: count }, () => `${c.kind} ${++n}`)
    }
  }
  return picks
}

describe('class files', () => {
  it('every built-in class file is valid, and every SRD class is there with its subclass (and 2 more)', () => {
    // every built-in class file is valid, and every SRD class is there with its subclass
    {
      expect(lib.problems).toEqual([])
      const classes = lib.all.filter((c) => c.kind === 'class').map((c) => c.id)
      for (const id of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard', 'summoner']) expect(classes).toContain(id)
      for (const c of lib.all.filter((x) => x.kind === 'subclass')) expect(lib.get(c.parent!), `${c.id} has no class ${c.parent}`).toBeDefined()
      expect(lib.subclassesOf('fighter').map((s) => s.name)).toEqual(expect.arrayContaining(['Champion', 'Hedge Blade']))
      // SRD text is whole.
      expect(lib.get('fighter')!.levels['2'].find((f) => f.name === 'Action Surge')!.text).toMatch(/one additional action/)
    }

    // a broken file is reported, not used
    {
      const l = classLibrary([...files, { file: 'campaign/bad.json', json: { schemaVersion: 1, id: 'Bad Id', name: 'x' } }])
      expect(l.problems.join()).toMatch(/campaign\/bad\.json/)
      expect(l.get('Bad Id')).toBeUndefined()
    }

    // a campaign file with the same id replaces the built-in one (homebrew tweaks)
    {
      const fighter = structuredClone(lib.get('fighter')!) as ClassFile
      fighter.hitDie = 'd12'
      const l = classLibrary([...files, { file: 'campaign/fighter.json', json: fighter }])
      expect(l.get('fighter')!.hitDie).toBe('d12')
    }
  })
})

describe('spell slots', () => {
  const at = (id: string, level: number, sub?: string) => ({ cls: lib.get(id)!, sub: sub ? lib.get(sub) : undefined, level })
  it('single classes use their own tables (and 3 more)', () => {
    // single classes use their own tables
    expect(slotsFor([at('wizard', 5)]).slots).toEqual([4, 3, 2])
    expect(slotsFor([at('paladin', 1)]).slots).toEqual([2])
    expect(slotsFor([at('paladin', 5)]).slots).toEqual([4, 2])
    expect(slotsFor([at('ranger', 20)]).slots).toEqual([4, 3, 3, 3, 2])
    expect(slotsFor([at('fighter', 2)]).slots).toEqual([])
    expect(slotsFor([at('fighter', 3, 'hedge-blade')]).slots).toEqual([2])
    expect(slotsFor([at('fighter', 7, 'hedge-blade')]).slots).toEqual([4, 2])
    expect(slotsFor([at('fighter', 19, 'hedge-blade')]).slots).toEqual([4, 3, 3, 1])
    expect(slotsFor([at('warlock', 5)])).toEqual({ slots: [], pact: { count: 2, level: 3 } })

    // the SRD class tables agree with the slot rule at every level
    for (const id of ['bard', 'cleric', 'druid', 'sorcerer', 'wizard', 'paladin', 'ranger']) {
      const c = lib.get(id)!
      for (let l = 1; l <= 20; l++) {
        const table = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => Number(c.columns![`Slots Lv ${k}`]?.[l - 1] ?? 0)).filter((n) => n > 0)
        expect(slotsFor([at(id, l)]).slots, `${id} ${l}`).toEqual(table)
      }
    }

    // multiclass casters add their levels; pact slots stay apart
    {
      // Wizard 3 + Paladin 4 (round up 2) = caster level 5.
      expect(slotsFor([at('wizard', 3), at('paladin', 4)]).slots).toEqual(FULL_SLOTS[4])
      // Hedge Blade 7 (third, round down: 2) + Wizard 2 = 4.
      expect(slotsFor([at('fighter', 7, 'hedge-blade'), at('wizard', 2)]).slots).toEqual(FULL_SLOTS[3])
      const r = slotsFor([at('warlock', 3), at('sorcerer', 2)])
      expect(r.slots).toEqual(FULL_SLOTS[1])
      expect(r.pact).toEqual({ count: 2, level: 2 })
    }

    // a house rule can give a class another table (for example a Hedge Blade on the half-caster table)
    expect(slotsFor([at('fighter', 13, 'hedge-blade')], { slotTable: { fighter: 'half-up' } }).slots).toEqual([4, 3, 3, 1])
  })
})

describe('old sheets', () => {
  it('reads the classes from the subtitle; the wizard says when it guessed, and refuses a sheet with no class', () => {
    // reads the classes from the subtitle
    expect(guessClasses({ subtitle: 'Level 12 Human Fighter (Hedge Blade), Farmer', values: { level: 13 } }, lib.all)).toEqual([
      { id: 'fighter', name: 'Fighter', level: 13, subclass: 'hedge-blade', subclassName: 'Hedge Blade' }
    ])
    expect(guessClasses({ subtitle: 'Level 3 Human Ranger (Hunter), Soldier', values: { level: 3 } }, lib.all)[0]).toMatchObject({ id: 'ranger', level: 3, subclass: 'hunter' })
    expect(guessClasses({ subtitle: 'Fighter 5 / Wizard 3', values: { level: 8 } }, lib.all)).toMatchObject([
      { id: 'fighter', level: 5 },
      { id: 'wizard', level: 3 }
    ])
    expect(guessClasses({ subtitle: 'A mysterious stranger', values: { level: 4 } }, lib.all)).toEqual([])

    // the wizard says when it guessed, and refuses a sheet with no class
    {
      const s = sheetOf({ subtitle: 'Level 3 Human Ranger (Hunter)', values: { level: 3, str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 8 } })
      const o = levelUpOptions(s, sys, lib)
      expect(o.guessed).toBe(true)
      expect(o.classChoices[0]).toMatchObject({ id: 'ranger', current: true, level: 3 })
      const none = sheetOf({ subtitle: 'Nobody yet', values: { level: 1 } })
      expect(() => levelUpOptions(none, sys, lib, { classId: 'fighter' })).toThrow(LevelUpError)
    }
  })
})

describe('levelling up', () => {
  const ranger = (): Sheet =>
    sheetOf({
      subtitle: 'Level 3 Human Ranger (Hunter), Soldier',
      classes: [{ id: 'ranger', name: 'Ranger', level: 3, subclass: 'hunter', subclassName: 'Hunter' }],
      values: { level: 3, str: 12, dex: 17, con: 14, int: 10, wis: 14, cha: 8, spell_ability: 'wis', prof_stealth: 2, prof_survival: 1 },
      hp: { current: 28, max: 31, temp: 0 },
      resources: [
        { name: 'Level 1 slots', kind: 'slot', level: 1, current: 3, max: 3, reset: 'long' },
        { name: 'Favored Enemy', kind: 'feature', current: 2, max: 2, reset: 'long' },
        { name: 'Hit dice', kind: 'hitdie', die: 'd10', current: 3, max: 3, reset: 'long' }
      ],
      features: [{ name: 'Favored Enemy', source: 'Ranger 1' }]
    })

  it('shows what level 4 brings, with the choices (and 4 more)', () => {
    // shows what level 4 brings, with the choices
    {
      const o = levelUpOptions(ranger(), sys, lib, { classId: 'ranger' })
      expect(o).toMatchObject({ newClassLevel: 4, newTotalLevel: 4, multiclass: false, hitDie: 'd10', fixedHp: 6, conMod: 2 })
      expect(o.features!.map((f) => f.name)).toContain('Ability Score Improvement')
      const kinds = o.choices!.map((c) => c.kind)
      expect(kinds).toEqual(expect.arrayContaining(['asi', 'spell']))
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      expect(sp).toMatchObject({ list: 'Ranger', maxSpellLevel: 1 })
    }

    // a level with fixed HP, an ASI and a spell
    {
      const s = ranger()
      const o = levelUpOptions(s, sys, lib, { classId: 'ranger' })
      const asi = o.choices!.find((c) => c.kind === 'asi')!
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      const r = applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { asi: { dex: 1, con: 1 } }, [sp.key]: ['Ensnaring Strike'] } }, {
        spell: (n) => (n === 'Ensnaring Strike' ? { level: 1, school: 'Conjuration', concentration: true } : null)
      })
      const a = r.sheet
      expect(a.values).toMatchObject({ level: 4, dex: 18, con: 15 })
      // Con 14 → 15 doesn't change the modifier: 6 + 2.
      expect(a.hp).toMatchObject({ max: 39, current: 36 })
      expect(r.hpGain).toBe(8)
      expect(a.classes).toEqual([{ id: 'ranger', name: 'Ranger', level: 4, subclass: 'hunter', subclassName: 'Hunter' }])
      expect(a.subtitle).toBe('Level 4 Human Ranger (Hunter), Soldier')
      expect(a.resources.find((x) => x.kind === 'hitdie')).toMatchObject({ max: 4, current: 4 })
      expect(a.spells.find((x) => x.name === 'Ensnaring Strike')).toMatchObject({ level: 1, concentration: true, prepared: true })
      expect(r.lines.join('\n')).toMatch(/Dexterity 17 → 18/)
      expect(makeCalc(a, sys).num('prof')).toBe(2)
    }

    // a higher Con modifier raises earlier levels too, and a rolled die is checked
    {
      const s = ranger()
      s.values.con = 15
      const o = levelUpOptions(s, sys, lib, { classId: 'ranger' })
      const asi = o.choices!.find((c) => c.kind === 'asi')!
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      const picks = { [asi.key]: { asi: { con: 1, dex: 1 } }, [sp.key]: ['Alarm'] }
      const r = applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'roll', roll: 9 }, picks })
      // 9 + 3 (Con 16) + 3 earlier levels × 1.
      expect(r.hpGain).toBe(15)
      expect(() => applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'roll', roll: 11 }, picks })).toThrow(/can't roll 11/)
    }

    // refuses missing or wrong picks
    {
      const s = ranger()
      const o = levelUpOptions(s, sys, lib, { classId: 'ranger' })
      const asi = o.choices!.find((c) => c.kind === 'asi')!
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      expect(() => applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [sp.key]: ['Alarm'] } })).toThrow(/Ability Score Improvement/)
      expect(() => applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { asi: { dex: 3 } }, [sp.key]: ['Alarm'] } })).toThrow(/\+2 to one/)
      expect(() => applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { asi: { dex: 2 } }, [sp.key]: [] } })).toThrow(/choose 1/)
      expect(() =>
        applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { asi: { dex: 2 } }, [sp.key]: ['Cone of Cold'] } }, { spell: () => ({ level: 5 }) })
      ).toThrow(/up to level 1/)
    }

    // a feat instead of the ASI, with its +1
    {
      const s = ranger()
      const o = levelUpOptions(s, sys, lib, { classId: 'ranger' })
      const asi = o.choices!.find((c) => c.kind === 'asi')!
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      const look = { feat: (n: string) => (n === 'Tough' ? { text: 'Your HP max goes up by 2 per level.', page: 'PHB p.211' } : n === 'Observant' ? { text: 'Quick eyes.', abilities: ['int', 'wis'] as ('int' | 'wis')[] } : null) }
      const r = applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { feat: 'Observant', ability: 'wis' }, [sp.key]: ['Alarm'] } }, look)
      expect(r.sheet.values.wis).toBe(15)
      expect(r.sheet.features.find((f) => f.name === 'Observant')!.text).toMatch(/Quick eyes/)
      expect(() => applyLevelUp(s, sys, lib, { classId: 'ranger', hp: { mode: 'fixed' }, picks: { [asi.key]: { feat: 'Observant', ability: 'str' }, [sp.key]: ['Alarm'] } }, look)).toThrow(/raises/)
    }
  })

  it('a counter grows with the table (Fighter: Second Wind 3 → 4, Indomitable at 9 and 13) (and 2 more)', () => {
    // a counter grows with the table (Fighter: Second Wind 3 → 4, Indomitable at 9 and 13)
    {
      const s = sheetOf({
        subtitle: 'Level 9 Human Fighter (Champion)',
        classes: [{ id: 'fighter', name: 'Fighter', level: 9, subclass: 'champion', subclassName: 'Champion' }],
        values: { level: 9, str: 18, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
        resources: [
          { name: 'Second Wind', kind: 'feature', current: 1, max: 3, reset: 'long' },
          { name: 'Indomitable', kind: 'feature', current: 1, max: 1, reset: 'long' },
          { name: 'Hit dice', kind: 'hitdie', die: 'd10', current: 9, max: 9, reset: 'long' }
        ]
      })
      const o = levelUpOptions(s, sys, lib, { classId: 'fighter' })
      const r = applyLevelUp(s, sys, lib, { classId: 'fighter', hp: { mode: 'fixed' }, picks: autoPicks(o, s) })
      expect(r.sheet.resources.find((x) => x.name === 'Second Wind')).toMatchObject({ max: 4, current: 2 })
      expect(r.sheet.resources.find((x) => x.name === 'Action Surge')).toMatchObject({ max: 1, reset: 'short' })
    }

    // house rules: kept counters and the half-caster table for a borrowed list (like Corin)
    {
      const s = sheetOf({
        subtitle: 'Level 13 Human Fighter (Hedge Blade), Farmer',
        values: { level: 13, str: 20, dex: 12, con: 14, int: 15, wis: 10, cha: 10, spell_ability: 'int' },
        hp: { current: 140, max: 140, temp: 0 },
        tweaks: { slotTable: { fighter: 'half-up' }, hpPerLevel: 2, keep: ['Second Wind'] },
        resources: [
          { name: 'Level 1 slots', kind: 'slot', level: 1, current: 4, max: 4, reset: 'long' },
          { name: 'Level 2 slots', kind: 'slot', level: 2, current: 3, max: 3, reset: 'long' },
          { name: 'Level 3 slots', kind: 'slot', level: 3, current: 3, max: 3, reset: 'long' },
          { name: 'Level 4 slots', kind: 'slot', level: 4, current: 1, max: 1, reset: 'long' },
          { name: 'Second Wind', kind: 'feature', current: 3, max: 3, reset: 'long' },
          { name: 'Hit dice', kind: 'hitdie', die: 'd10', current: 13, max: 13, reset: 'long' }
        ]
      })
      const o = levelUpOptions(s, sys, lib, { classId: 'fighter' })
      expect(o.guessed).toBe(true)
      expect(o.classes).toEqual([{ id: 'fighter', name: 'Fighter', level: 13, subclass: 'hedge-blade', subclassName: 'Hedge Blade' }])
      const picks = autoPicks(o, s)
      // Raise abilities that don't touch HP.
      picks[o.choices!.find((c) => c.kind === 'asi')!.key] = { asi: { int: 1, wis: 1 } }
      const r = applyLevelUp(s, sys, lib, { classId: 'fighter', hp: { mode: 'fixed' }, picks, classes: o.classes })
      // Fighter 14 on the half-caster table = Paladin 14: 4/3/3/1 → level 4 stays 1 (Paladin 15 gets 2).
      expect(r.sheet.resources.find((x) => x.kind === 'slot' && x.level === 4)!.max).toBe(1)
      // 6 + 2 Con + 2 house rule.
      expect(r.hpGain).toBe(10)
      expect(r.sheet.resources.find((x) => x.name === 'Second Wind')!.max).toBe(3)
      expect(r.kept.join(' ')).toMatch(/Second Wind: kept/)
      expect(r.sheet.classes![0].level).toBe(14)
      // Without the house rule, the third-caster table would be lower: the sheet's slots are kept and the difference reported.
      const plain = { ...s, tweaks: undefined }
      const r2 = applyLevelUp(plain, sys, lib, { classId: 'fighter', hp: { mode: 'fixed' }, picks, classes: o.classes })
      expect(r2.sheet.resources.find((x) => x.kind === 'slot' && x.level === 3)!.max).toBe(3)
      expect(r2.kept.join(' ')).toMatch(/Level 3 slots: your sheet has 3, the table says 2/)
    }

    // picking a subclass brings its features of that level
    {
      const s = sheetOf({
        subtitle: 'Level 2 Fighter',
        classes: [{ id: 'fighter', name: 'Fighter', level: 2 }],
        values: { level: 2, str: 16, dex: 12, con: 14, int: 14, wis: 10, cha: 8 }
      })
      let o = levelUpOptions(s, sys, lib, { classId: 'fighter' })
      const sub = o.choices!.find((c) => c.kind === 'subclass')!
      expect(sub.subclasses!.map((x) => x.id)).toContain('hedge-blade')
      o = levelUpOptions(s, sys, lib, { classId: 'fighter', picks: { [sub.key]: ['hedge-blade'] } })
      expect(o.features!.map((f) => f.name)).toEqual(expect.arrayContaining(['Steel Focus', 'Spellcasting']))
      const spell = o.choices!.find((c) => c.kind === 'spell')!
      expect(spell).toMatchObject({ list: 'Wizard', maxSpellLevel: 1, count: 3 })
      const r = applyLevelUp(s, sys, lib, { classId: 'fighter', hp: { mode: 'fixed' }, picks: { ...autoPicks(o, s), [sub.key]: ['hedge-blade'] } })
      expect(r.sheet.classes![0]).toMatchObject({ subclass: 'hedge-blade', level: 3 })
      expect(r.sheet.resources.find((x) => x.kind === 'slot' && x.level === 1)!.max).toBe(2)
      expect(r.sheet.values.spell_ability).toBe('int')
      expect(r.sheet.spells.filter((x) => x.level === 0)).toHaveLength(2)
    }
  })

  it('multiclassing checks the requirement, gives a new hit die and the multiclass skill (and 2 more)', () => {
    // multiclassing checks the requirement, gives a new hit die and the multiclass skill
    {
      const s = sheetOf({
        subtitle: 'Level 5 Fighter',
        classes: [{ id: 'fighter', name: 'Fighter', level: 5, subclass: 'champion', subclassName: 'Champion' }],
        values: { level: 5, str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8, training: 'All armor' },
        resources: [{ name: 'Hit dice', kind: 'hitdie', die: 'd10', current: 5, max: 5, reset: 'long' }]
      })
      const o0 = levelUpOptions(s, sys, lib)
      expect(o0.classChoices.find((c) => c.id === 'rogue')).toMatchObject({ ok: true })
      expect(o0.classChoices.find((c) => c.id === 'wizard')).toMatchObject({ ok: false, why: 'Wizard needs Intelligence 13' })
      const o = levelUpOptions(s, sys, lib, { classId: 'rogue' })
      expect(o.multiclass).toBe(true)
      const mc = o.choices!.find((c) => c.feature === 'Multiclass Rogue')!
      expect(mc).toMatchObject({ kind: 'skill', count: 1 })
      // Expertise can take the skill picked for multiclassing, so ask again with that pick.
      const o2 = levelUpOptions(s, sys, lib, { classId: 'rogue', picks: autoPicks(o, s) })
      expect(o2.choices!.find((c) => c.kind === 'expertise')!.skills).toEqual([mc.skills![0]])
      const r = applyLevelUp(s, sys, lib, { classId: 'rogue', hp: { mode: 'fixed' }, picks: autoPicks(o2, s) })
      expect(r.sheet.classes!.map((c) => `${c.id} ${c.level}`)).toEqual(['fighter 5', 'rogue 1'])
      expect(r.sheet.values.level).toBe(6)
      expect(r.sheet.resources.find((x) => x.name === 'Hit dice (d8)')).toMatchObject({ max: 1 })
      expect(r.hpGain).toBe(7)
      expect(String(r.sheet.values.training)).toMatch(/Rogue:/)
      expect(r.sheet.features.map((f) => f.name)).toContain('Sneak Attack')
    }

    // the revised Summoner offers only its own spell list, up to the level it can cast
    {
      const s = sheetOf({ subtitle: 'Level 4 Summoner', classes: [{ id: 'summoner', name: 'Summoner', level: 4, subclass: 'bond-of-the-ward' }], values: { level: 4, cha: 16 }, spells: [{ id: 'bless', name: 'Bless', level: 1, prepared: true }] })
      const o = levelUpOptions(s, sys, lib, { classId: 'summoner' })
      const sp = o.choices!.find((c) => c.kind === 'spell')!
      expect(sp.from).toEqual(expect.arrayContaining(['Healing Word', 'Hold Person', 'Misty Step']))
      expect(sp.from).not.toContain('Bless')
      expect(sp.from).not.toContain('Haste')
      expect(() => applyLevelUp(s, sys, lib, { classId: 'summoner', hp: { mode: 'fixed' }, picks: { ...autoPicks(o, s), [sp.key]: ['Fireball'] } })).toThrow(/isn't on the Summoner list/)
      const r = applyLevelUp(s, sys, lib, { classId: 'summoner', hp: { mode: 'fixed' }, picks: { ...autoPicks(o, s), [sp.key]: ['Misty Step'] } })
      expect(r.sheet.spells.find((x) => x.name === 'Misty Step')).toMatchObject({ level: 2 })
    }

    // every class goes from level 1 to 20 without a hitch
    for (const id of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard', 'summoner']) {
      let s = sheetOf({ subtitle: `Level 1 ${id}`, classes: [{ id, name: lib.get(id)!.name, level: 1 }], values: { level: 1, str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8, prof_stealth: 1, prof_perception: 1, prof_athletics: 1, prof_arcana: 1, prof_insight: 1, prof_history: 1 } })
      for (let l = 2; l <= 20; l++) {
        const o = levelUpOptions(s, sys, lib, { classId: id })
        let picks = autoPicks(o, s)
        // A subclass picked now brings its own choices.
        const o2 = levelUpOptions(s, sys, lib, { classId: id, picks })
        picks = { ...autoPicks(o2, s), ...picks }
        s = applyLevelUp(s, sys, lib, { classId: id, hp: { mode: 'fixed' }, picks }).sheet
        SheetSchema.parse(s)
      }
      expect(s.values.level, id).toBe(20)
      expect(s.classes![0].level).toBe(20)
      expect(s.classes![0].subclass, id).toBeTruthy()
      expect(makeCalc(s, sys).num('prof'), id).toBe(6)
      expect(s.resources.find((r) => r.kind === 'hitdie')!.max, id).toBe(20)
    }
  })
})

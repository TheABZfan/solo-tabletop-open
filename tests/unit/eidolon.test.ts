import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { SYSTEMS } from './helpers'
import { classLibrary, type ClassLibrary } from '../../src/shared/levelUp'
import { SystemSheetSchema, SheetSchema, makeCalc, withIds, type Sheet, type SystemSheet } from '../../src/shared/sheet'
import { eidolonContext, eidolonPoints, eidolonProblems, eidolonView, followEidolon, guessEidolon, onlyAdds, aspectBar } from '../../src/shared/eidolon'
import { EidolonRecordSchema, type EidolonRecord } from '../../src/shared/eidolonRules'
import { diffSheets, listOp, rest, setKey } from '../../src/shared/sheetOps'

let sys: SystemSheet
let files: { file: string; json: unknown }[]
let lib: ClassLibrary

beforeAll(async () => {
  const dir = path.join(SYSTEMS, 'dnd5e-2024')
  sys = SystemSheetSchema.parse(JSON.parse(await fs.readFile(path.join(dir, 'sheet.schema.json'), 'utf8')))
  const books = path.join(dir, 'classes', 'books')
  const names = ['summoner', ...['bulwark', 'snare', 'courser', 'talon', 'ward'].map((b) => `bond-of-the-${b}`)]
  files = await Promise.all(names.map(async (n) => ({ file: n, json: JSON.parse(await fs.readFile(path.join(books, `${n}.json`), 'utf8')) })))
  lib = classLibrary(files)
  expect(lib.problems).toEqual([])
})

const sheet = (o: Record<string, unknown>): Sheet => withIds(SheetSchema.parse({ schemaVersion: 1, hp: { current: 1, max: 1 }, ...o }))
const summoner = (level: number, cha: number, bond?: string): Sheet =>
  sheet({ id: 'pc', name: 'Edmund', values: { level, cha }, classes: [{ id: 'summoner', name: 'Summoner', level, ...(bond && level >= 3 ? { subclass: `bond-of-the-${bond}` } : {}) }] })
const A = (id: string, rank = 1, ...choices: string[]): EidolonRecord['aspects'][number] => ({ id, rank, ...(choices.length ? { choices } : {}) })
const record = (o: Record<string, unknown>): EidolonRecord => EidolonRecordSchema.parse({ master: 'pc', ...o })

function build(level: number, cha: number, bond: string, rec: Record<string, unknown>, base: Record<string, unknown> = {}): { s: Sheet; n: (k: string) => number; problems: string[]; master: Sheet } {
  const master = summoner(level, cha, bond)
  const r = record(rec)
  const ctx = eidolonContext(r, master, sys, lib)!
  const s = followEidolon(sheet({ id: 'eid', name: 'Eidolon', kind: 'companion', eidolon: r, ...base }), ctx)
  return { s, n: (k) => makeCalc(s, sys).num(k), problems: eidolonProblems(r, ctx), master }
}

describe("the four example Eidolons of the Summoner's own text", () => {
  it('The Lantern Knight (Humanoid, Bulwark, level 3) (and 3 more)', () => {
    // The Lantern Knight (Humanoid, Bulwark, level 3)
    {
      const { s, n, problems } = build(3, 16, 'bulwark', { form: 'humanoid', skill: 'insight', weapon: 'Longsword', shield: true, aspects: [A('natural-armour'), A('sturdy', 2), A('bond-speech')] })
      expect(problems).toEqual([])
      expect([n('ac'), s.hp.max, s.values.speed]).toEqual([17, 30, '30 ft.'])
      expect([n('dex_save'), n('con_save'), n('cha_save'), n('skill_insight')]).toEqual([4, 4, 2, 3])
      expect(s.actions[0]).toMatchObject({ name: 'Longsword', damage: '1d8+{spell_mod}', damageType: 'slashing' })
      expect([n('spell_attack'), n('spell_mod')]).toEqual([5, 3])
      expect(s.features.map((f) => f.name)).toEqual(expect.arrayContaining(['Challenge', 'Deflect', 'Intercept', 'Bond Speech', 'Sturdy ×2']))
      expect(s.features.some((f) => f.name === 'Aegis Form')).toBe(false)
      expect(s.subtitle).toBe('Level 3 Humanoid Eidolon · Bond of the Bulwark')
    }

    // Ashfang (Bestial, Bulwark, level 5)
    {
      const { s, n, problems } = build(5, 16, 'bulwark', { form: 'bestial', aspects: [A('natural-armour', 2), A('sturdy'), A('keen-senses'), A('bloodhound'), A('empathic-bond')] })
      expect(problems).toEqual([])
      expect([n('ac'), s.hp.max, s.values.speed, s.values.senses]).toEqual([17, 41, '40 ft.', 'Darkvision 60 ft.'])
      expect([n('str_save'), n('con_save'), n('skill_athletics'), n('spell_attack')]).toEqual([6, 5, 6, 6])
      expect(s.actions[0]).toMatchObject({ name: 'Claws', damage: '1d8+{spell_mod}', damageType: 'slashing' })
      expect(s.actions[0].notes).toContain('Two attacks')
    }

    // The Ninth Silence (Aberrant, Snare, level 8)
    {
      const { s, n, problems } = build(8, 18, 'snare', { form: 'aberrant', aspects: [A('blink-step'), A('vigilant-mind'), A('natural-armour'), A('sturdy'), A('keen-senses'), A('silent-sentinel')] })
      expect(problems).toEqual([])
      expect([n('ac'), s.hp.max, n('con_save'), n('cha_save'), n('skill_insight'), n('spell_attack'), n('spell_dc')]).toEqual([16, 46, 5, 3, 4, 7, 15])
      expect(s.actions[0]).toMatchObject({ damage: '1d8+{spell_mod}', damageType: 'bludgeoning' })
      expect(s.features.find((f) => f.name === 'Grasping Limbs')?.source).toBe('Free from Bond of the Snare')
      expect(s.resources.map((r) => [r.name, r.max, r.reset])).toEqual([['Blink Step', 3, 'long'], ['Snarl of Thorns', 3, 'long']])
    }

    // Cinderhoof (Bestial, Courser, level 11)
    {
      const { s, n, problems } = build(11, 20, 'courser', { form: 'bestial', attackName: 'Hooves', aspects: [A('natural-armour', 2), A('sturdy', 2), A('energy-strikes', 1, 'Fire'), A('swift'), A('universal-speech')] })
      expect(problems).toEqual([])
      expect([n('ac'), s.hp.max, s.values.speed, n('str_save'), n('con_save'), n('skill_athletics'), n('spell_attack')]).toEqual([18, 72, '50 ft.', 7, 6, 7, 9])
      expect(s.actions[0]).toMatchObject({ name: 'Hooves', damage: '1d10+{spell_mod}', damageType: 'fire' })
      expect(s.values.size).toBe('Large')
    }
  })
})

describe('points and rules', () => {
  const ctxOf = (level: number, rec: EidolonRecord, bond?: string) => eidolonContext(rec, summoner(level, 16, bond), sys, lib)!
  it('pays for a utility aspect from both pools together (and 5 more)', () => {
    // pays for a utility aspect from both pools together
    {
      const r = record({ form: 'bestial', aspects: [A('universal-speech')] })
      expect(eidolonPoints(r, ctxOf(7, r))).toEqual({ regular: { have: 5, used: 1 }, utility: { have: 2, used: 2 } })
    }

    // says what does not fit
    {
      const r = record({ form: 'humanoid', aspects: [A('swift'), A('sturdy', 3), A('trampling-charge'), A('shared-resistance'), A('skilled'), A('no-such-aspect')] })
      const p = eidolonProblems(r, ctxOf(1, r)).join('\n')
      for (const t of ['Choose the skill of the Humanoid form', 'can be taken 2 times', 'only for the Bestial form', 'needs Summoner level 7', 'Skilled: choose', '"no-such-aspect" is not in the current', 'more than there are']) expect(p).toContain(t)
    }

    // knows what excludes, requires and is already covered
    {
      const r = record({ form: 'bestial', aspects: [A('soul-rend', 1, 'Psychic')] })
      const c = ctxOf(9, r, 'bulwark')
      const bar = (id: string) => aspectBar(c.rules.aspects.find((a) => a.id === id)!, r, c)
      expect([bar('energy-strikes'), bar('shared-resistance'), bar('guardian-reflex'), bar('swift')]).toEqual(["Can't be combined with Soul Rend", 'Needs Elemental Hide', 'Bond of the Bulwark covers this already', null])
    }

    // knows additions from changes
    expect(onlyAdds([A('sturdy')], [A('sturdy', 2), A('swift')])).toBe(true)
    expect(onlyAdds([A('sturdy', 2)], [A('sturdy')])).toBe(false)
    expect(onlyAdds([A('skilled', 1, 'arcana')], [A('skilled', 2, 'stealth', 'arcana')])).toBe(false)

    // uses the Summoner level only, not the character level
    {
      const m = summoner(5, 16)
      m.values.level = 11
      m.classes!.push({ id: 'fighter', name: 'Fighter', level: 6 })
      expect(eidolonContext(record({ form: 'bestial' }), m, sys, lib)!.level).toBe(5)
    }

    // works for a stranger with no Summoner sheet
    {
      const r = record({ master: undefined, summoner: { level: 10, cha: 18, bond: 'bond-of-the-talon' }, form: 'winged' })
      const c = eidolonContext(r, undefined, sys, lib)!
      expect([c.level, c.chaMod, c.bondFile?.name]).toEqual([10, 4, 'Bond of the Talon'])
    }
  })
})

describe('a sheet that follows', () => {
  const rec = { form: 'aberrant', aspects: [A('blink-step')] }
  it('is the same when worked out again (and 4 more)', () => {
    // is the same when worked out again
    {
      const { s, master } = build(8, 18, 'snare', rec)
      const again = followEidolon(SheetSchema.parse(JSON.parse(JSON.stringify(s))) as Sheet, eidolonContext(s.eidolon!, master, sys, lib)!)
      expect(diffSheets(s, again)).toEqual([])
    }

    // keeps hand-made entries, typed numbers and wounds
    {
      const { s, master } = build(8, 18, 'snare', rec, { hp: { current: 20, max: 46 }, features: [{ name: 'Lantern crest' }] })
      let t = setKey(s, sys, 'values.ac', 20)
      t = setKey(t, sys, 'hp.max', 60)
      t = followEidolon(t, eidolonContext(t.eidolon!, master, sys, lib)!)
      expect([t.values.ac, t.hp.max, t.features.at(-1)?.name]).toEqual([20, 60, 'Lantern crest'])
      t = setKey(setKey(t, sys, 'values.ac', null), sys, 'hp.max', null)
      t = followEidolon(t, eidolonContext(t.eidolon!, master, sys, lib)!)
      expect([t.values.ac, t.hp.max, t.eidolon!.typed]).toEqual([15, 38, undefined])
    }

    // adds the difference to current HP when the Summoner levels, but not to a fallen Eidolon
    for (const [now, then] of [[20, 24], [0, 0]]) {
      const { s } = build(8, 18, 'snare', rec, { hp: { current: now, max: 38 } })
      expect(followEidolon(s, eidolonContext(s.eidolon!, summoner(9, 18, 'snare'), sys, lib)!).hp).toMatchObject({ max: 42, current: then })
    }

    // never gives spent uses back when an aspect is swapped out and in, until a rest
    {
      const { s, master } = build(8, 18, 'snare', rec)
      const go = (x: Sheet, aspects: EidolonRecord['aspects']): Sheet => followEidolon({ ...x, eidolon: { ...x.eidolon!, aspects } }, eidolonContext(x.eidolon!, master, sys, lib)!)
      const left = (x: Sheet): number | undefined => x.resources.find((r) => r.name === 'Blink Step')?.current
      const spent = listOp(s, 'resources', 'update', 'Blink Step', { current: 1 })
      const without = go(spent, [])
      expect([left(without), left(go(without, rec.aspects))]).toEqual([undefined, 1])
      expect(left(go(rest(without, sys, 'short').sheet, rec.aspects))).toBe(1)
      expect(left(go(rest(without, sys, 'long').sheet, rec.aspects))).toBe(3)
    }

    // refuses to edit an entry that follows the aspects
    {
      const { s } = build(8, 18, 'snare', rec)
      expect(() => listOp(s, 'actions', 'update', 'Tendril', { damage: '9d9' })).toThrow('follows those')
      expect(() => listOp(s, 'features', 'remove', 'Blink Step')).toThrow('follows those')
      expect(listOp(s, 'actions', 'update', 'Tendril', { effect: 'slash' }).actions[0].effect).toBe('slash')
    }
  })
})

describe('changing the rules', () => {
  const pack = { schemaVersion: 1, id: 'summoner-war', name: 'Summoner war', kind: 'eidolon', parent: 'summoner' }
  it("a campaign adds aspects and forms and tunes others, without touching the class's own file; reports an incomplete addition and leaves the rest working", () => {
    // a campaign adds aspects and forms and tunes others, without touching the class's own file
    {
      const l = classLibrary([
        ...files,
        {
          file: 'pack',
          json: {
            ...pack,
            forms: [{ id: 'construct', name: 'Construct', str: 17, dex: 10, con: 16, speed: { walk: 25 }, saves: ['str', 'con'], skill: 'athletics', damageType: 'force', attack: 'Slam' }],
            aspects: [
              { id: 'stone-skin', name: 'Stone Skin', group: 'Defensive adaptations', points: 2, text: 'Harder still.', form: 'construct', effects: { ac: 2, hpPerLevel: 1 } },
              { id: 'sturdy', points: 2 }
            ],
            remove: ['swift']
          }
        }
      ])
      expect(l.problems).toEqual([])
      const r = record({ form: 'construct', aspects: [A('stone-skin'), A('sturdy'), A('swift')] })
      const c = eidolonContext(r, summoner(8, 18), sys, l)!
      const s = followEidolon(sheet({ id: 'eid', name: 'Golem', kind: 'companion', eidolon: r }), c)
      expect([s.values.ac, s.hp.max, s.actions[0].name, eidolonPoints(r, c).regular.used]).toEqual([17, 54, 'Slam', 4])
      // An aspect the new rules no longer have: kept on the sheet, told, and harmless.
      expect(eidolonProblems(r, c)).toEqual(['The aspect "swift" is not in the current Eidolon rules, so it does nothing and costs nothing.'])
      expect(lib.get('summoner')!.eidolon!.aspects.find((a) => a.id === 'sturdy')!.points).toBe(1)
    }

    // reports an incomplete addition and leaves the rest working
    {
      const l = classLibrary([...files, { file: 'pack', json: { ...pack, aspects: [{ id: 'half-made', name: 'Half made' }] } }])
      expect(l.problems.join()).toContain('"Half made" is not complete')
      expect(l.get('summoner')!.eidolon!.aspects.length).toBe(lib.get('summoner')!.eidolon!.aspects.length)
    }
  })
})

describe('the picker and older sheets', () => {
  it('compares before and after, with what can be taken; reads a sheet written by hand: form, skill, aspects, weapon and Shield, and gives the same numbers', () => {
    // compares before and after, with what can be taken
    {
      const { s, master } = build(8, 18, 'snare', { form: 'aberrant', aspects: [A('blink-step')] })
      const ctx = eidolonContext(s.eidolon!, master, sys, lib)!
      const v = eidolonView(s, { ...s.eidolon!, aspects: [A('blink-step'), A('sturdy', 2)] }, ctx)
      expect(v.stats.find((x) => x.label === 'Max HP')).toEqual({ label: 'Max HP', before: '38', after: '54' })
      expect(v.points.regular).toEqual({ have: 6, used: 4 })
      expect(v.aspects.find((a) => a.id === 'sturdy')).toMatchObject({ rank: 2, had: 0, bar: 'Taken' })
      expect(v.aspects.find((a) => a.id === 'blindsight')?.bar).toBe('Needs Summoner level 9')
    }

    // reads a sheet written by hand: form, skill, aspects, weapon and Shield, and gives the same numbers
    {
      const f = (name: string, text = '') => ({ name, text })
      const old = sheet({
        id: 'orsa', name: 'Orsa', kind: 'companion', subtitle: 'Level 4 Humanoid Eidolon · Bond of the Bulwark',
        values: { level: 4, str: 14, dex: 14, con: 14, int: 10, wis: 12, cha: 10, ac: 17, speed: '30 ft.', prof_insight: 1 },
        hp: { current: 34, max: 34 },
        actions: [{ name: 'Longsword', attack: 7, damage: '1d8+5' }],
        features: [f('Bond Speech', 'Utility aspect'), f('Natural Armour and Sturdy', 'One rank each (2 regular points).'), f('Deflect'), f('Intercept'), f('Keen Senses'), f('Bound Being')],
        inventory: [f('Manifested longsword'), f('Manifested shield')].map((x) => ({ name: x.name }))
      })
      const master = summoner(4, 20, 'bulwark')
      const ctx = eidolonContext(record({ form: 'humanoid' }), master, sys, lib)!
      const { rec, used } = guessEidolon(old, master, ctx)
      expect(rec).toMatchObject({ form: 'humanoid', skill: 'insight', weapon: 'Longsword', shield: true })
      expect(rec.aspects.map((a) => [a.id, a.rank]).sort()).toEqual([['bond-speech', 1], ['keen-senses', 1], ['natural-armour', 1], ['sturdy', 1]])
      expect(used).toHaveLength(7)
      expect(eidolonProblems(rec, ctx)).toEqual([])
      const s = followEidolon({ ...old, eidolon: rec }, ctx)
      const c = makeCalc(s, sys)
      expect([c.num('ac'), s.hp, c.num('spell_attack'), c.num('passive_perception')]).toEqual([17, { current: 34, max: 34, temp: 0 }, 7, 16])
    }
  })
})

describe("a campaign's own aspects", () => {
  it("the GM guide's example file works, and changes only what it names", async () => {
    const guide = await fs.readFile(path.join(SYSTEMS, 'dnd5e-2024', 'guide', 'eidolons.md'), 'utf8')
    const pack = JSON.parse(/```json\n([\s\S]*?)```/.exec(guide)![1])
    // And a change to one field of an aspect that needs a level: the level must stay.
    pack.aspects.push({ id: 'titanic', points: 3 })
    const own = classLibrary([...files, { file: 'ashen-pacts', json: pack }])
    expect(own.problems).toEqual([])
    const of = (l: ClassLibrary, id: string) => eidolonContext(record({ form: 'humanoid' }), summoner(4, 18), sys, l)!.rules.aspects.find((a) => a.id === id)
    expect(of(own, 'ember-hide')).toMatchObject({ points: 1, level: 3, effects: { ac: 1 } })
    expect(of(own, 'swift')).toEqual({ ...of(lib, 'swift'), points: 2 })
    expect(of(own, 'titanic')).toEqual({ ...of(lib, 'titanic'), points: 3 })
    expect(of(own, 'mimicry')).toBeUndefined()
    expect(of(lib, 'mimicry')).toBeDefined()
  })
})

import { beforeAll, describe, expect, it } from 'vitest'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { SheetSchema, SystemSheetSchema, diceFrom, fillText, followFormulas, makeCalc, withIds, type Sheet, type SystemSheet } from '../../src/shared/sheet'
import { applyLevelUp, classLibrary, levelUpOptions, type ClassLibrary, type LevelUpOptions, type Pick } from '../../src/shared/levelUp'
import { checkSheet, type SheetFinding } from '../../src/shared/sheetCheck'
import { rest } from '../../src/shared/sheetOps'
import { composeForPlayer } from '../../src/shared/aiPlayer'
import { newFindings } from '../../src/main/sheetCheckService'
import { SYSTEMS } from './helpers'

let sys: SystemSheet
let lib: ClassLibrary

beforeAll(async () => {
  sys = SystemSheetSchema.parse(JSON.parse(await readFile(path.join(SYSTEMS, 'dnd5e-2024', 'sheet.schema.json'), 'utf8')))
  const files: { file: string; json: unknown }[] = []
  for (const sub of ['srd', 'books']) {
    const dir = path.join(SYSTEMS, 'dnd5e-2024', 'classes', sub)
    for (const f of await readdir(dir)) if (f.endsWith('.json')) files.push({ file: `${sub}/${f}`, json: JSON.parse(await readFile(path.join(dir, f), 'utf8')) })
  }
  lib = classLibrary(files)
})

function picksFor(o: LevelUpOptions): Record<string, Pick> {
  const picks: Record<string, Pick> = {}
  let n = 0
  for (const c of o.choices ?? []) {
    const count = c.count ?? 1
    if (c.kind === 'subclass') picks[c.key] = [c.subclasses![0].id]
    else if (c.kind === 'asi') picks[c.key] = { asi: { con: 2 } }
    else if (c.kind === 'feat') picks[c.key] = { feat: `Feat ${++n}` }
    else if (c.kind === 'skill' || c.kind === 'expertise') picks[c.key] = (c.skills ?? []).slice(0, count)
    else if (c.kind === 'option') picks[c.key] = (c.options?.length ? c.options.map((x) => x.name) : c.from?.length ? c.from : Array.from({ length: count }, () => `Option ${++n}`)).slice(0, count)
    else picks[c.key] = Array.from({ length: count }, () => `${c.kind} ${++n}`)
  }
  return picks
}

/** A character built the way the app builds one: level 1 by hand (saves, level 1 features), then the wizard. */
function build(id: string, level: number, extra: Partial<Sheet> = {}): Sheet {
  const cls = lib.get(id)!
  const values: Record<string, number | string> = { level: 1, str: 10, dex: 14, con: 14, int: 10, wis: 14, cha: 16 }
  for (const a of cls.saves ?? []) values[`${a}_save_prof`] = 1
  if (cls.spellcasting) values.spell_ability = cls.spellcasting.ability
  const features = (cls.levels['1'] ?? []).filter((f) => !f.marker).map((f) => ({ name: f.name, text: 'Rules text.' }))
  let s = withIds(SheetSchema.parse({ schemaVersion: 1, id: 'pc', name: 'Test', kind: 'pc', hp: { current: 10, max: 10, temp: 0 }, classes: [{ id, name: cls.name, level: 1 }], values, features, ...extra }))
  for (let l = 2; l <= level; l++) {
    const o = levelUpOptions(s, sys, lib, { classId: id })
    let picks = picksFor(o)
    picks = { ...picksFor(levelUpOptions(s, sys, lib, { classId: id, picks })), ...picks }
    s = applyLevelUp(s, sys, lib, { classId: id, hp: { mode: 'fixed' }, picks }).sheet
  }
  return s
}

const wrong = (f: SheetFinding[]): string[] => f.filter((x) => x.level === 'wrong').map((x) => x.text)

describe('sheet check', () => {
  it('finds nothing wrong on a sheet the wizard built, for every SRD class (and 4 more)', () => {
    // finds nothing wrong on a sheet the wizard built, for every SRD class
    for (const id of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard']) {
      const s = build(id, 6)
      expect(wrong(checkSheet(s, sys, lib)), id).toEqual([])
    }

    // reports what slipped on the AI-played sheets: features from a later level, rests, stale DCs, cantrips, proficiency counters, overrides, a missing class
    {
      const druid = build('druid', 5)
      const wild = druid.resources.find((r) => r.name === 'Wild Shape')!
      expect(wild.shortRegain).toBe(1)
      delete wild.shortRegain
      const later = Object.entries(lib.get('druid')!.levels).find(([lv, list]) => Number(lv) > 5 && list.some((f) => !f.marker && !/improvement|subclass/i.test(f.name)))!
      const lateName = later[1].find((f) => !f.marker && !/improvement|subclass/i.test(f.name))!.name
      druid.features.push({ id: 'late', name: lateName, text: 'x' })
      druid.spells.push({ id: 'thorn-whip', name: 'Thorn Whip', level: 0, damage: '1d6', concentration: false, ritual: false, prepared: true })
      druid.spells.push({ id: 'entangle', name: 'Entangle', level: 1, notes: 'Strength save DC 11.', concentration: true, ritual: false, prepared: true })
      druid.resources.push({ id: 'breath', name: 'Breath Weapon', current: 2, max: 2, reset: 'long', kind: 'feature' })
      druid.values.senses = 'Darkvision 60 ft., Passive Perception 11'
      druid.overrides = { ac: 15 }
      const found = checkSheet(druid, sys, lib)
      const all = found.map((f) => f.text).join('\n')
      expect(all).toMatch(/Wild Shape should get one use back on a Short Rest/)
      expect(all).toContain(`${lateName} is a Druid level`)
      expect(all).toMatch(/Thorn Whip does 1d6; at character level 5 a cantrip rolls 2 dice/)
      expect(all).toMatch(/Entangle says DC 11 \(spell save DC is 13\)/)
      expect(all).toMatch(/Passive Perception 11 \(it is \d+\)/)
      expect(all).toMatch(/Breath Weapon has 2 uses; it gets as many as the Proficiency Bonus \(3\)/)
      expect(found.find((f) => f.text.startsWith('Armor Class is typed over'))?.level).toBe('check')

      const { classes: _c, ...noClass } = druid
      expect(wrong(checkSheet(noClass as Sheet, sys, lib)).join()).toMatch(/no class entry/)
    }

    // level-up makes cantrips and proficiency counters follow the character; rests give back one use
    {
      const s = build('sorcerer', 4)
      s.spells.push({ id: 'fire-bolt', name: 'Fire Bolt', level: 0, damage: '1d10', concentration: false, ritual: false, prepared: true })
      s.spells.push({ id: 'eldritch-blast', name: 'Eldritch Blast', level: 0, damage: '1d10', concentration: false, ritual: false, prepared: true })
      s.resources.push({ id: 'breath', name: 'Breath Weapon', current: 1, max: 2, reset: 'long', kind: 'feature' })
      const up = applyLevelUp(s, sys, lib, { classId: 'sorcerer', hp: { mode: 'fixed' }, picks: picksFor(levelUpOptions(s, sys, lib, { classId: 'sorcerer' })) }).sheet
      const calc = makeCalc(up, sys)
      expect(diceFrom(up.spells.find((x) => x.name === 'Fire Bolt')!.damage!, calc)).toBe('2d10')
      expect(up.spells.find((x) => x.name === 'Eldritch Blast')!.damage).toBe('1d10')
      const breath = up.resources.find((r) => r.name === 'Breath Weapon')!
      expect([breath.maxFrom, breath.max, breath.current]).toEqual(['prof', 3, 2])

      // A counter that follows a formula moves with the sheet.
      const lower = followFormulas({ ...structuredClone(up), values: { ...up.values, level: 4 } }, sys)
      expect(lower.resources.find((r) => r.name === 'Breath Weapon')!.max).toBe(2)

      const cleric = build('cleric', 2)
      cleric.resources.find((r) => r.name === 'Channel Divinity')!.current = 0
      const rested = rest(cleric, sys, 'short').sheet
      expect(rested.resources.find((r) => r.name === 'Channel Divinity')!.current).toBe(1)
    }

    // numbers in braces follow the sheet; unknown braces stay as written
    {
      const calc = makeCalc({ values: { level: 5, wis: 16, spell_ability: 'wis' }, overrides: {} }, sys)
      expect(fillText('Investigation DC {spell_dc}, {cantrip_dice}d8, {nonsense here!}', calc.num)).toBe('Investigation DC 14, 2d8, {nonsense here!}')
    }

    // the AI player is handed each finding once, and again if it comes back
    {
      const s = build('fighter', 3)
      const bad = { sheet: s, findings: [{ level: 'wrong' as const, text: 'X is wrong.' }] }
      const reported = new Set<string>()
      expect(newFindings([bad], reported)).toHaveLength(1)
      expect(newFindings([bad], reported)).toHaveLength(0)
      expect(newFindings([{ sheet: s, findings: [] }], reported)).toHaveLength(0)
      expect(newFindings([bad], reported)).toHaveLength(1)
      const text = composeForPlayer({ characters: ['Test'], gmWords: 'Go on.', log: [], playerPlays: [], sheetCheck: 'Test:\n- WRONG: X is wrong.' })
      expect(text).toMatch(/checked your characters' sheets[\s\S]*X is wrong\.[\s\S]*Keeping these sheets right is your job/)
    }
  })
})

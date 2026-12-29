import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { SYSTEMS } from './helpers'
import { AncestriesFileSchema, BackgroundsFileSchema, Pf2eClassSchema, spellSlots, type Pf2eData } from '../../src/shared/pf2eClasses'
import { applyBuild, applyLevelUp, buildRecord, fillOptions, planBuild, planLevelUp, type LibraryPick, type Picks } from '../../src/shared/pf2eBuild'
import { SheetSchema, type Sheet } from '../../src/shared/sheet'

const DIR = path.join(SYSTEMS, 'pf2e-remaster')
function loadData(): Pf2eData {
  const classes = readdirSync(path.join(DIR, 'classes'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => Pf2eClassSchema.parse(JSON.parse(readFileSync(path.join(DIR, 'classes', f), 'utf8'))))
  const anc = AncestriesFileSchema.parse(JSON.parse(readFileSync(path.join(DIR, 'origins', 'ancestries.json'), 'utf8')))
  const bg = BackgroundsFileSchema.parse(JSON.parse(readFileSync(path.join(DIR, 'origins', 'backgrounds.json'), 'utf8')))
  return { classes, ancestries: anc.ancestries, versatile: anc.versatileHeritages, backgrounds: bg.backgrounds }
}

const feat = (name: string, level: number, featType: string[], traits: string[] = featType): LibraryPick => ({ name, level, book: 'X', featType, traits })
const FEATS: LibraryPick[] = [
  feat('Sudden Charge', 1, ['fighter', 'barbarian']),
  feat('Vicious Swing', 1, ['fighter']),
  feat('Aggressive Block', 2, ['fighter']),
  feat('Swipe', 4, ['fighter', 'barbarian']),
  feat('Quick Bomber', 1, ['alchemist']),
  feat('Natural Ambition', 1, ['human']),
  feat('Cooperative Nature', 1, ['human']),
  feat('Assurance', 1, ['general', 'skill']),
  feat('Toughness', 1, ['general']),
  feat('Underwater Marauder', 1, ['general', 'skill']),
  feat('Fleet', 1, ['general'])
]
const blank = (): Sheet => SheetSchema.parse({ schemaVersion: 1, id: 'hero', name: 'Hero', kind: 'pc', hp: { current: 1, max: 1 } }) as Sheet

function build(data: Pf2eData, picks: Picks): Sheet {
  const plan = planBuild(data, picks)
  const slots = fillOptions(plan.slots, FEATS, [])
  return applyBuild(blank(), data, slots, picks, { feat: (n) => ({ text: `${n} text` }) }).sheet
}

function levelTo(data: Pf2eData, s: Sheet, picksFor: (level: number) => Picks, to: number): Sheet {
  const cls = data.classes.find((c) => c.id === buildRecord(s)!.classId)!
  while (Number(s.values.level) < to) {
    const p = picksFor(Number(s.values.level) + 1)
    const plan = planLevelUp(s, cls, data, p)
    const slots = fillOptions(plan.slots, FEATS, [], s.features.map((f) => f.name))
    s = applyLevelUp(s, cls, data, slots, p, {}, false).sheet
  }
  return s
}

const FIGHTER: Picks = {
  ancestry: 'human',
  heritage: 'Skilled Human',
  background: 'sailor',
  class: 'fighter',
  ancestryBoostMode: 'standard',
  ancestryFree: ['str', 'cha'],
  keyAttribute: 'str',
  backgroundBoost: 'dex',
  backgroundFree: 'wis',
  freeBoosts: ['con', 'dex', 'cha', 'str'],
  skills: ['diplomacy', 'deception', 'intimidation', 'acrobatics'],
  ancestryFeat: 'Natural Ambition',
  classFeat: 'Sudden Charge',
  armor: 'heavy',
  name: 'Brand'
}

describe('2e class files', () => {
  const data = loadData()
  it('has all 18 classes, 16 ancestries and the backgrounds; no class ever lowers a rank or jumps past legendary; spell slot tables', () => {
    // has all 18 classes, 16 ancestries and the backgrounds
    expect(data.classes.map((c) => c.id).sort()).toEqual(
      ['alchemist', 'animist', 'barbarian', 'bard', 'champion', 'cleric', 'druid', 'exemplar', 'fighter', 'investigator', 'monk', 'oracle', 'ranger', 'rogue', 'sorcerer', 'swashbuckler', 'witch', 'wizard'].sort()
    )
    expect(data.ancestries).toHaveLength(16)
    expect(data.backgrounds.length).toBeGreaterThan(60)
    for (const c of data.classes) expect(c.levels.map((l) => l.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))

    // no class ever lowers a rank or jumps past legendary
    for (const c of data.classes) {
      const cur: Record<string, number> = { ...c.initial.ranks } as Record<string, number>
      for (const l of c.levels) for (const [k, v] of Object.entries(l.ranks ?? {})) {
        expect(v, `${c.id} ${l.level} ${k}`).toBeGreaterThan(cur[k] ?? 0)
        cur[k] = v!
      }
    }

    // spell slot tables
    expect(spellSlots('full', 1)).toEqual([2])
    expect(spellSlots('full', 4)).toEqual([3, 3])
    expect(spellSlots('sorcerer', 3)).toEqual([4, 3])
    expect(spellSlots('full', 20)).toEqual([3, 3, 3, 3, 3, 3, 3, 3, 3, 1])
    expect(spellSlots('bounded', 5)).toEqual([0, 2, 2])
    expect(spellSlots('bounded', 20)).toEqual([0, 0, 0, 0, 0, 0, 0, 2, 2])
  })
})

describe('Level 1 builder', () => {
  const data = loadData()
  it('builds a fighter (and 3 more)', () => {
    // builds a fighter
    {
      const s = build(data, FIGHTER)
      expect(s.name).toBe('Brand')
      expect(s.values.str).toBe(3) // human free + key + free
      expect(s.values.cha).toBe(2)
      expect(s.values.dex).toBe(2)
      expect(s.values.key_attribute).toBe('str')
      expect(s.hp.max).toBe(8 + 10 + 1)
      expect(s.values.fort_rank).toBe(2)
      expect(s.values.armor_rank).toBe(1)
      expect(s.values.prof_athletics).toBe(1) // Sailor
      expect(s.values.lore1_name).toBe('Sailing Lore')
      expect(s.features.map((f) => f.name)).toEqual(expect.arrayContaining(['Reactive Strike', 'Sudden Charge', 'Natural Ambition', 'Underwater Marauder']))
      expect(SheetSchema.safeParse(s).success).toBe(true)
    }

    // asks for the right number of skills (Int counts)
    {
      const plan = planBuild(data, { ...FIGHTER, freeBoosts: ['con', 'dex', 'int', 'str'] })
      expect(plan.slots.find((x) => x.key === 'skills')!.count).toBe(4 + 1)
      expect(plan.fixedSkills).toEqual(['athletics'])
    }

    // only offered feats of the class, up to the level
    {
      const slots = fillOptions(planBuild(data, FIGHTER).slots, FEATS, [])
      const cf = slots.find((x) => x.key === 'classFeat')!.options!.map((o) => o.value)
      expect(cf).toContain('Sudden Charge')
      expect(cf).not.toContain('Swipe')
      expect(cf).not.toContain('Quick Bomber')
    }

    // refuses missing picks
    {
      const picks = { ...FIGHTER, skills: ['diplomacy'] }
      const plan = planBuild(data, picks)
      expect(() => applyBuild(blank(), data, fillOptions(plan.slots, FEATS, []), picks, {})).toThrow(/pick 4/)
    }
  })
})

describe('Level-up', () => {
  const data = loadData()
  const picksFor = (level: number): Picks => {
    const p: Picks = { classFeat: 'Aggressive Block', skillFeat: 'Assurance', generalFeat: 'Toughness', skill: level === 3 ? 'diplomacy' : 'deception', ancestryFeat: 'Cooperative Nature' }
    if (level === 5) Object.assign(p, { boosts: ['con', 'dex', 'str', 'wis'] })
    return p
  }
  it('takes a fighter to 5th: HP, Will expertise, weapon mastery (and 2 more)', () => {
    // takes a fighter to 5th: HP, Will expertise, weapon mastery
    {
      let s = build(data, FIGHTER)
      s = levelTo(data, s, picksFor, 5)
      expect(s.values.level).toBe(5)
      expect(s.values.will_rank).toBe(2)
      expect(s.values.str).toBe(4)
      // 19 at 1st; +11 at 2-4 (10+1); at 5th 10+2 plus 1 for each of 4 earlier levels
      expect(s.hp.max).toBe(19 + 11 * 3 + 12 + 4)
      expect(s.features.map((f) => f.name)).toContain('Fighter weapon mastery')
      expect(s.values.prof_diplomacy).toBe(2)
    }

    // a skill increase can only go up to the level cap
    {
      let s = build(data, FIGHTER)
      s = levelTo(data, s, picksFor, 4)
      const cls = data.classes.find((c) => c.id === 'fighter')!
      const plan = planLevelUp(s, cls, data, {})
      expect(plan.slots.find((x) => x.key === 'skill')!.options!.some((o) => o.value === 'diplomacy')).toBe(false) // expert already, master needs 7th
    }

    // spontaneous casters get spell slots and repertoire picks
    {
      const bard = { ...FIGHTER, class: 'bard', option: 'Maestro', keyAttribute: undefined, classFeat: undefined, freeBoosts: ['cha', 'dex', 'con', 'wis'], skills: ['diplomacy', 'deception', 'intimidation', 'society'], armor: 'light' } as unknown as Picks
      let s = build(data, bard)
      expect(s.resources.find((r) => r.kind === 'slot' && r.level === 1)!.max).toBe(2)
      expect(s.resources.find((r) => r.kind === 'focus')!.max).toBe(1)
      const cls = data.classes.find((c) => c.id === 'bard')!
      const plan = planLevelUp(s, cls, data, {})
      expect(plan.slots.find((x) => x.key === 'spells')!.count).toBe(1)
      s = levelTo(data, s, () => ({ classFeat: 'x', skillFeat: 'Assurance' }), 2)
      expect(s.resources.find((r) => r.kind === 'slot' && r.level === 1)!.max).toBe(3)
    }
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { encounterCheck, gmDrawEncounter, HISTORY_FILE } from '../../src/main/encounters'
import { fightStarted, foeKindOf, gmDrawQuest, gmEnemyPlan, gmVariety } from '../../src/main/variety'
import type { RulesLibrary } from '../../src/main/rules'
import {
  buildPf2ePool,
  drawEncounter,
  emptyHistory,
  parseTerrain,
  pf2eBudget,
  pf2eForParty,
  pf2eType,
  pf2eXp,
  seeded,
  type BestiaryData
} from '../../src/shared/encounters'
import {
  chooseQuest,
  drawPlan,
  drawQuests,
  emptyLedger,
  kindOfType,
  PLAN_COOL_DOWN,
  recordFight,
  recordPlan,
  TACTICS,
  varietyNudge,
  varietyReport,
  type FoeKind
} from '../../src/shared/variety'
import { SYSTEMS } from './helpers'

const PF2E = path.join(SYSTEMS, 'pf2e-remaster')

const pf = (name: string, level: number, traits: string[], extra: Record<string, unknown> = {}) => ({
  name,
  kind: 'creature',
  book: 'MC',
  level: String(level),
  traits,
  rarity: 'common',
  path: `text/MC/creature/${name.toLowerCase().replace(/\W+/g, '-')}.md`,
  summary: `Creature ${level}; ${traits.join(', ')}; Perception +10`,
  ...extra
})

const ENTRIES = [
  pf('Wolf', 1, ['medium', 'animal']),
  pf('Dire Wolf', 3, ['large', 'animal']),
  pf('Grizzly Bear', 3, ['large', 'animal']),
  pf('Owlbear', 4, ['large', 'animal']),
  pf('Goblin Warrior', -1, ['small', 'goblin', 'humanoid']),
  pf('Ogre Warrior', 3, ['large', 'giant', 'humanoid']),
  pf('Zombie Shambler', -1, ['medium', 'mindless', 'undead', 'unholy', 'zombie']),
  pf('Ghoul Stalker', 1, ['medium', 'ghoul', 'undead', 'unholy']),
  pf('Giant Viper', 2, ['medium', 'animal']),
  pf('Satyr', 4, ['medium', 'fey']),
  pf('Twigjack', 3, ['tiny', 'fey']),
  pf('Old Gnasher', 25, ['huge', 'demon', 'fiend', 'unholy'], { rarity: 'unique' }),
  pf('Mythic Griffon', 6, ['large', 'animal', 'mythic'], { book: 'WOI' }),
  pf('Old Owlbear', 4, ['large', 'animal'], { legacy: true, book: 'CRB' })
]

const DATA: BestiaryData = {
  habitats: { wolf: ['Forest', 'Hill'], 'goblin warrior': ['Forest', 'Urban'], 'zombie shambler': ['Underdark'] },
  tropical: [],
  hot: [],
  cold: [],
  exclude: ['old gnasher'],
  families: { wolf: 'wolf', 'dire wolf': 'wolf' },
  familyPrefixes: []
}

describe('2e encounter maths (GM Core)', () => {
  it('prices creatures by level against the party and budgets by party size (and 3 more)', async () => {
    // prices creatures by level against the party and budgets by party size
    expect(pf2eXp(5, 5)).toBe(40)
    expect(pf2eXp(1, 5)).toBe(10)
    expect(pf2eXp(9, 5)).toBe(160)
    expect(pf2eXp(0, 5)).toBe(0) // more than 4 below: not in the table
    expect(pf2eBudget([5, 5, 5, 5], 'moderate')).toBe(80)
    expect(pf2eBudget([5, 5], 'moderate')).toBe(40)
    expect(pf2eBudget([5, 5, 5, 5, 5], 'high')).toBe(150)
    expect(pf2eBudget([5, 5, 5, 5], 'low')).toBe(60)

    // maps traits to types, and builds the pool without legacy, mythic, unique or excluded creatures
    {
      expect(pf2eType(['large', 'giant', 'humanoid'])).toBe('Giant')
      expect(pf2eType(['medium', 'human', 'humanoid'])).toBe('Humanoid')
      expect(pf2eType(['large', 'animal'])).toBe('Beast')
      expect(pf2eType(['large', 'beast'])).toBe('Monstrosity')
      const pool = buildPf2ePool(ENTRIES, DATA)
      const names = pool.map((c) => c.name)
      expect(names).not.toContain('Old Gnasher')
      expect(names).not.toContain('Mythic Griffon')
      expect(names).not.toContain('Old Owlbear')
      const wolf = pool.find((c) => c.name === 'Wolf')!
      expect(wolf).toMatchObject({ cr: 1, xp: 0, type: 'Beast', size: 'Medium', habitats: ['Forest', 'Hill'], family: 'wolf' })
      expect(pool.find((c) => c.name === 'Goblin Warrior')!.people).toBe(true)
      const priced = pf2eForParty(pool, [3, 3, 3, 3])
      expect(priced.find((c) => c.name === 'Wolf')!.xp).toBe(20)
      expect(priced.find((c) => c.name === 'Goblin Warrior')!.xp).toBe(10)
      expect(priced.find((c) => c.name === 'Satyr')!.xp).toBe(60)
    }

    // draws a GM Core encounter inside the budget
    {
      const pool = pf2eForParty(buildPf2ePool(ENTRIES, DATA), [3, 3, 3, 3])
      const h = emptyHistory()
      const rng = seeded(11)
      for (let i = 0; i < 30; i++) {
        const e = drawEncounter(pool, h, { system: 'pf2e', terrain: parseTerrain('forest'), levels: [3, 3, 3, 3], difficulty: 'moderate' }, rng)
        expect(e).not.toBeNull()
        expect(e!.budget).toBe(80)
        expect(e!.xp).toBeLessThanOrEqual(92)
        expect(e!.groups.every((g) => g.creature.cr <= 5)).toBe(true)
      }
    }

    // the shipped 2e bestiary tags every creature it names with known habitats
    {
      const data = JSON.parse(await readFile(path.join(PF2E, 'bestiary.json'), 'utf8')) as BestiaryData
      const ok = new Set(['Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Swamp', 'Underdark', 'Underwater', 'Urban', 'Planar', 'Any'])
      const names = Object.keys(data.habitats)
      expect(names.length).toBeGreaterThan(800)
      for (const n of names) {
        expect(n).toBe(n.toLowerCase())
        expect(data.habitats[n].length).toBeGreaterThan(0)
        for (const h of data.habitats[n]) expect(ok.has(h)).toBe(true)
      }
      expect(data.habitats['yeti']).toContain('Arctic')
      expect(data.habitats['wolf']).toContain('Forest')
      expect(data.cold).toContain('yeti')
    }
  })
})

describe('the variety ledger', () => {
  const fight = (kinds: FoeKind[], names = ['x']) => ({ kinds, names })

  it('maps creature words to broad kinds (and 3 more)', () => {
    // maps creature words to broad kinds
    expect(kindOfType('humanoid')).toBe('people')
    expect(kindOfType('Undead')).toBe('undead')
    expect(kindOfType('beast')).toBe('beast')
    expect(kindOfType('giant')).toBe('giant')
    expect(kindOfType('celestial')).toBe('planar')
    expect(kindOfType('')).toBeNull()

    // nudges when most recent fights were against people only, and stays quiet when the mix is fine
    {
      const l = emptyLedger()
      const at = (i: number) => new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString()
      ;['people', 'people', 'people', 'beast', 'people'].forEach((k, i) => recordFight(l, fight([k as FoeKind]), at(i)))
      expect(varietyNudge(l)).toMatch(/4 of the last 5 fights were against people only/)
      const mixed = emptyLedger()
      ;['people', 'beast', 'undead', 'people', 'construct'].forEach((k, i) => recordFight(mixed, fight([k as FoeKind]), at(i)))
      // no plans were drawn, so only that note
      expect(varietyNudge(mixed)).not.toMatch(/people only/)
      const report = varietyReport(l)
      expect(report).toMatch(/People only: 4 of 5/)
      expect(report).toMatch(/Not met in these fights: .*undead/)
    }

    // notices three fights running against the same non-human kind
    {
      const l = emptyLedger()
      ;['undead', 'undead', 'undead'].forEach((k, i) => recordFight(l, fight([k as FoeKind]), new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString()))
      expect(varietyNudge(l)).toMatch(/last three fights were all undead/)
    }

    // attaches the latest unused plan to the next fight
    {
      const l = emptyLedger()
      const now = new Date().toISOString()
      recordPlan(l, TACTICS[0], 'bandits', now)
      const f = recordFight(l, fight(['people']), now)
      expect(f.plan).toBe(TACTICS[0].name)
      expect(recordFight(l, fight(['people']), now).plan).toBeUndefined()
    }
  })
})

describe('enemy plans and quest seeds', () => {
  it('fits the mind and keeps recent plans out (and 2 more)', () => {
    // fits the mind and keeps recent plans out
    {
      const l = emptyLedger()
      const rng = seeded(3)
      const seen: string[] = []
      for (let i = 0; i < 12; i++) {
        const [p, alt] = drawPlan(l, { mind: 'clever', count: 4 }, rng)
        expect(p.minds).toContain('clever')
        expect(alt?.id).not.toBe(p.id)
        expect(l.plans.slice(-PLAN_COOL_DOWN).map((x) => x.id)).not.toContain(p.id)
        recordPlan(l, p, 'x', new Date().toISOString())
        seen.push(p.id)
      }
      expect(new Set(seen).size).toBeGreaterThan(6)
      const [solo] = drawPlan(emptyLedger(), { mind: 'mindless', count: 1 }, seeded(4))
      expect(solo.minds).toContain('mindless')
      expect(solo.group).toBeFalsy()
    }

    // draws three different seeds, avoids the last jobs and records the chosen one
    {
      const l = emptyLedger()
      const rng = seeded(8)
      const seeds = drawQuests(l, rng)
      expect(seeds).toHaveLength(3)
      expect(new Set(seeds.map((s) => s.job.id)).size).toBe(3)
      expect(new Set(seeds.map((s) => s.opposition.id)).size).toBe(3)
      l.questDraft = { at: new Date().toISOString(), seeds: seeds.map((s) => ({ job: s.job.id, opposition: s.opposition.id, title: 't' })) }
      expect(chooseQuest(l, 4, new Date().toISOString())).toBeNull()
      const rec = chooseQuest(l, 2, new Date().toISOString(), 'The drowned bell')
      expect(rec).toMatchObject({ job: seeds[1].job.id, title: 'The drowned bell' })
      expect(l.questDraft).toBeUndefined()
      // the job just used is rare in the next draws
      let again = 0
      for (let i = 0; i < 40; i++) if (drawQuests(l, rng).some((s) => s.job.id === rec!.job)) again++
      expect(again).toBeLessThan(10)
    }

    // leans away from people as opposition when fights have been people-heavy
    {
      const l = emptyLedger()
      for (let i = 0; i < 8; i++) recordFight(l, { kinds: ['people'], names: ['Bandit'] }, new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString())
      const rng = seeded(21)
      let people = 0
      for (let i = 0; i < 60; i++) people += drawQuests(l, rng).filter((s) => ['rival', 'faction', 'criminals'].includes(s.opposition.id)).length
      expect(people / 180).toBeLessThan(0.1)
    }
  })
})

describe('2e campaign: draw, plans, quests and the ledger at the table', () => {
  let tmp: string
  let table: Table
  let rules: RulesLibrary

  beforeEach(async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'variety-'))
    const dir = path.join(tmp, 'camp')
    await cp(path.join(PF2E, 'template'), dir, { recursive: true })
    const lib = path.join(tmp, 'Rules', 'pf2e')
    await mkdir(path.join(lib, 'index'), { recursive: true })
    await writeFile(path.join(lib, 'index', 'entries.jsonl'), ENTRIES.map((e) => JSON.stringify(e)).join('\n') + '\n')
    rules = { root: lib } as unknown as RulesLibrary
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS })
  })

  afterEach(async () => {
    await table.close()
    await rm(tmp, { recursive: true, force: true })
  })

  const history = async () => JSON.parse(await readFile(path.join(table.dir, HISTORY_FILE), 'utf8'))

  it('draws from the 2e library with GM Core words and an enemy plan', async () => {
    expect(table.family()).toBe('pf2e')
    const out = await gmDrawEncounter(table, rules, { terrain: 'forest', party_levels: [3, 3, 3, 3], difficulty: 'high' })
    expect(out).toMatch(/^Encounter drawn \(forest; severe for 4 characters of level 3, 3, 3, 3: \d+ XP of a 120 XP budget\)/)
    expect(out).toMatch(/creature -?\d+, \d+ XP each/)
    expect(out).toMatch(/npc_from_library creature: "/)
    expect(out).toMatch(/Enemy plan: /)
    const h = await history()
    expect(h.plans).toHaveLength(1)
    expect(h.draws).toHaveLength(1)
  })

  it('records a fight when initiative starts, with kinds from the token, the library and the name', async () => {
    await table.scenes.addToken({ id: 'w1', name: 'Wolf 1', owner: 'gm', cell: 'B2', color: '#000', hidden: false, size: 'medium', conditions: [] })
    await table.scenes.addToken({ id: 'b1', name: 'Bandit 1', owner: 'gm', cell: 'C2', color: '#000', hidden: false, size: 'medium', conditions: [] })
    await table.scenes.addToken({ id: 'g1', name: 'Strange Thing', owner: 'gm', cell: 'D2', color: '#000', hidden: false, size: 'medium', conditions: [], kind: 'undead' })
    await table.scenes.addToken({ id: 'a1', name: 'Friendly Guide', owner: 'gm', cell: 'E2', color: '#000', hidden: false, size: 'medium', conditions: [], side: 'ally' })
    await gmEnemyPlan(table, rules, { foes: 'wolves and a bandit', mind: 'clever', count: 3 })
    await table.initiativeStart([{ token: 'w1', init: 15 }, { token: 'b1', init: 12 }, { token: 'g1', init: 9 }, { token: 'a1', init: 5 }])
    expect(await fightStarted(table, rules)).toBe('')
    const h = await history()
    expect(h.fights).toHaveLength(1)
    expect(h.fights[0].kinds.sort()).toEqual(['beast', 'people', 'undead'])
    expect(h.fights[0].names).toEqual(['Wolf', 'Bandit 1', 'Strange Thing'])
    expect(h.fights[0].plan).toBeTruthy()
    expect(await gmVariety(table, rules)).toMatch(/Last 1 fights:/)
  })

  it('classifies tokens on 2e library sheets by their traits', async () => {
    const tok = { name: 'Grub', sheet: undefined as string | undefined }
    const pool = buildPf2ePool(ENTRIES, DATA)
    expect(foeKindOf(table, { name: 'Ogre Warrior 2' }, pool)?.kind).toBe('giant')
    expect(foeKindOf(table, { name: 'Dockside Smuggler' }, pool)?.kind).toBe('people')
    expect(foeKindOf(table, tok, pool)?.kind).toBeDefined()
    expect(foeKindOf(table, { name: 'Crate', kind: 'object' }, pool)).toBeNull()
  })

  it('draws quest seeds with library foes and records the chosen one', async () => {
    const out = await gmDrawQuest(table, rules, { terrain: 'forest' })
    expect(out.split('\n').filter((l) => /^\d\. /.test(l))).toHaveLength(3)
    expect(out).toMatch(/sensible things they tried and why those failed/)
    await expect(gmDrawQuest(table, rules, { choose: 3 })).resolves.toMatch(/^Recorded: /)
    await expect(gmDrawQuest(table, rules, { choose: 1 })).rejects.toThrow(/no drawn seed/)
    expect((await history()).quests).toHaveLength(1)
  })

  it('npc_from_library style check: an undrawn hostile creature gets the reminder unless it is a story foe', async () => {
    expect(await encounterCheck(table, rules, { name: 'Owlbear', monster: 'Owlbear' })).toMatch(/was not drawn/)
    expect(await encounterCheck(table, rules, { name: 'Satyr', monster: 'Satyr', story: 'the grove keeper' })).toBe('')
  })
})

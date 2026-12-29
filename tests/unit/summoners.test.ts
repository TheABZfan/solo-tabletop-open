import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { gmDrawEncounter } from '../../src/main/encounters'
import { setupEidolon } from '../../src/main/eidolonService'
import type { RulesLibrary } from '../../src/main/rules'
import { gmDrawQuest } from '../../src/main/variety'
import { changeHouseRules } from '../../src/main/houseRules'
import { loadClasses } from '../../src/main/levelUpService'
import { SUMMONERS_FILE, bringSummoner, gmDrawSummoner, summonerText } from '../../src/main/summoners'
import { eidolonContext, eidolonProblems } from '../../src/shared/eidolon'
import type { EidolonRecord } from '../../src/shared/eidolonRules'
import { seeded } from '../../src/shared/encounters'
import { EIDOLON_BONDS, EIDOLON_LOOKS, SUMMONER_PACE, comesNow, drawEidolon, emptySummoners, gapPassed, pickAspects, type SummonerRecord } from '../../src/shared/summoners'
import { SYSTEMS, tempCampaign } from './helpers'

let cleanup: () => Promise<void>
let table: Table
beforeEach(async () => {
  const c = await tempCampaign()
  cleanup = c.cleanup
  table = await Table.open(c.dir, { systemsDir: SYSTEMS })
})
afterEach(async () => {
  await table.close()
  await cleanup()
})

const FORMS = ['bestial', 'serpentine', 'winged', 'aberrant', 'humanoid']
const kept = (look: string, form: string, bond: string, session: number | null = 1): SummonerRecord => ({ id: look, at: '2026-01-01T00:00:00.000Z', session, look, form, bond, level: 3, role: 'traveller', person: '', aspects: [] })

describe('other Summoners', () => {
  it('no eidolon comes twice, nor a form with the same bond while others are left, nor one like an eidolon in play', () => {
    const f = emptySummoners()
    const rng = seeded(5)
    const mine = { form: 'humanoid', bond: 'bond-of-the-bulwark', text: 'A grey badger in plate' }
    const pairs = new Set<string>()
    for (let i = 0; i < 20; i++) {
      const d = drawEidolon(f, [mine], FORMS, EIDOLON_BONDS, rng)!
      expect(d.look.kin, d.look.id).not.toContain('badger')
      pairs.add(`${d.look.form}/${d.bond}`)
      f.summoners.push(kept(d.look.id, d.look.form, d.bond))
    }
    expect(new Set(f.summoners.map((s) => s.look)).size).toBe(20)
    expect(pairs.size).toBe(20)
    expect(pairs.has('humanoid/bond-of-the-bulwark')).toBe(false)
  })

  it('is rare: about ten sessions apart with three draws a session, about twenty when very rare', () => {
    for (const [pace, lo, hi] of [['rare', 9, 13], ['very', 18, 23]] as const) {
      const rng = seeded(9)
      const f = emptySummoners()
      for (let s = 1; s <= 6000; s++) for (let i = 0; i < 3; i++) if (comesNow({ v: 1, summoners: f.summoners.slice(-1) }, pace, s, 0, rng)) f.summoners.push(kept('x', 'winged', 'b', s))
      const apart = 6000 / f.summoners.length
      expect(apart, pace).toBeGreaterThan(lo)
      expect(apart, pace).toBeLessThan(hi)
    }
    // No session digests: days stand in.
    const f = { v: 1 as const, summoners: [kept('x', 'winged', 'b', null)] }
    expect(gapPassed(f, 'rare', null, Date.parse('2026-01-20'))).toBe(false)
    expect(gapPassed(f, 'rare', null, Date.parse('2026-03-20'))).toBe(true)
  })

  it('every eidolon fits the rules at every level and spends its points', async () => {
    const lib = await loadClasses(table)
    const known = new Set(lib.get('summoner')!.eidolon!.aspects.map((a) => a.id))
    expect(new Set(EIDOLON_LOOKS.map((l) => l.id)).size).toBe(EIDOLON_LOOKS.length)
    for (const look of EIDOLON_LOOKS) {
      for (const id of look.aspects) expect(known.has(id), `${look.id}: ${id}`).toBe(true)
      for (let level = 1; level <= 20; level++)
        for (const bond of EIDOLON_BONDS) {
          const rec: EidolonRecord = { classId: 'summoner', form: look.form, skill: 'insight', summoner: { level, cha: 16, bond }, aspects: [] }
          const ctx = eidolonContext(rec, undefined, table.sheets.system!, lib)!
          rec.aspects = pickAspects(look, rec, ctx)
          expect(eidolonProblems(rec, ctx), `${look.id} level ${level} ${bond}`).toEqual([])
          expect(rec.aspects.length, `${look.id} level ${level}`).toBeGreaterThan(0)
        }
    }
  })

  it('comes only where the switch is on, waits until met, then keeps away; the story can still ask for one', async () => {
    const always = (): number => 0
    expect(await bringSummoner(table, 'patron', 4, always)).toBeNull()
    await expect(gmDrawSummoner(table, {}, 4)).rejects.toThrow(/off in this campaign/)
    await changeHouseRules(table, { type: 'set', key: 'otherSummoners', choice: 'rare' })
    const s = (await bringSummoner(table, 'patron', 4, always))!
    expect(summonerText(s)).toMatch(/eidolon do: "setup"[\s\S]*met: true/)
    expect(await bringSummoner(table, 'patron', 4, always)).toBeNull()
    await expect(gmDrawSummoner(table, {}, 4)).rejects.toThrow(/Too soon/)
    await gmDrawSummoner(table, { id: s.id, met: true, name: 'Oda', eidolon: 'Button' }, 4)
    // Twins on purpose: the same eidolon, asked for by name.
    await gmDrawSummoner(table, { why: 'her twin', same_as: s.id, role: 'foe' }, 4)
    const f = JSON.parse(await readFile(path.join(table.dir, SUMMONERS_FILE), 'utf8')) as { summoners: SummonerRecord[] }
    expect(f.summoners.map((x) => x.look)).toEqual([s.look, s.look])
    expect(f.summoners[0]).toMatchObject({ name: 'Oda', eidolon: 'Button', met: {} })
    expect(await gmDrawSummoner(table, { list: true }, 4)).toMatch(/Oda and Button[\s\S]*Not met yet/)
  })
  it('turns up in an encounter draw or a quest seed, and one reroll gives a creature instead', async () => {
    const lib = path.join(path.dirname(table.dir), 'Rules')
    await mkdir(path.join(lib, 'index'), { recursive: true })
    const wolf = { name: 'Wolf', kind: 'monster', book: 'MM', pdfPage: 10, pdfPages: '10-10', summary: 'CR 1/4 · Medium Beast · AC 13 · HP 20 · Habitat: Forest' }
    await writeFile(path.join(lib, 'index', 'entries.jsonl'), JSON.stringify(wolf) + '\n')
    const rules = { root: lib } as unknown as RulesLibrary
    const forest = { terrain: 'forest', party_levels: [1, 1], difficulty: 'moderate' as const }
    await changeHouseRules(table, { type: 'set', key: 'otherSummoners', choice: 'rare' })
    const chance = SUMMONER_PACE.rare.chance
    SUMMONER_PACE.rare.chance = 1
    try {
      const out = await gmDrawEncounter(table, rules, forest)
      expect(out).toMatch(/another Summoner[\s\S]*the two count together: [\d,]+ XP against/)
      // The call it gives works as written.
      const call = /form: "([a-z]+)", summoner: (\{.*?\}), aspects: (\[.*?\])/.exec(out)!
      const aspects = (JSON.parse(call[3]) as (string | { aspect: string; rank: number })[]).map((x) => (typeof x === 'string' ? { id: x, rank: 1 } : { id: x.aspect, rank: x.rank }))
      await setupEidolon(table, { name: 'Button', record: { classId: 'summoner', form: call[1], skill: 'insight', summoner: JSON.parse(call[2]), aspects } }, { who: 'gm' })
      expect(await gmDrawEncounter(table, rules, { ...forest, reroll: 'nobody lives here' })).toMatch(/Wolf/)
      expect(await gmDrawQuest(table, rules, {})).not.toMatch(/Summoner/)
      // The encounter's Summoner was never met; long after, the quest draw may bring them or another.
      const file = path.join(table.dir, SUMMONERS_FILE)
      await writeFile(file, (await readFile(file, 'utf8')).replace(/"at": "20\d\d/, '"at": "2020'))
      expect(await gmDrawQuest(table, rules, {})).toMatch(/A rare thing: in seed [123]/)
    } finally {
      SUMMONER_PACE.rare.chance = chance
    }
  })
})

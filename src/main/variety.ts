import { randomInt } from 'node:crypto'
import type { Table } from './table'
import type { RulesLibrary } from './rules'
import { TableError } from './jsonStore'
import { averageLevel, loadPool, partyLevels, withHistory } from './encounters'
import { bringSummoner, summonerText } from './summoners'
import { partyReport, partySheets } from './partyReport'
import { autoRecipe } from '../shared/spriteRules'
import {
  parseTerrain,
  pf2eForParty,
  pf2ePartyLevel,
  pf2eType,
  ringOf,
  type BestiaryData,
  type Creature,
  type EncounterHistory,
  type Terrain
} from '../shared/encounters'
import {
  chooseQuest,
  drawPlan,
  drawQuests,
  kindOfDrawType,
  kindOfType,
  mindOf,
  planText,
  questText,
  questTitle,
  recordFight,
  recordPlan,
  varietyNudge,
  varietyReport,
  type FoeKind,
  type Mind
} from '../shared/variety'

// The variety ledger for the open campaign: fights recorded when initiative starts, enemy plans, quest seeds.
// It lives in encounters/history.json with the encounter draw's history (src/main/encounters.ts).

const rng = (): number => randomInt(0, 2 ** 32) / 2 ** 32

const EMPTY_DATA: BestiaryData = { habitats: {}, tropical: [], hot: [], cold: [], exclude: [], families: {}, familyPrefixes: [] }

async function poolOrEmpty(t: Table, rules: RulesLibrary | null | undefined): Promise<{ pool: Creature[]; data: BestiaryData }> {
  try {
    return await loadPool(t, rules)
  } catch {
    return { pool: [], data: EMPTY_DATA }
  }
}

/** The ledger, read-modify-write, one change at a time (the same queue and file as the draw). */
async function withLedger<T>(t: Table, rules: RulesLibrary | null | undefined, fn: (h: EncounterHistory, pool: Creature[]) => T | Promise<T>): Promise<T> {
  const { pool, data } = await poolOrEmpty(t, rules)
  return withHistory(t, pool, data, (h) => fn(h, pool))
}

const bare = (s: string): string => s.trim().toLowerCase().replace(/\s*(?:\(\d+\)|#?\d+)$/, '').trim()

/** What kind of foe a token is: its kind, its sheet, the library, or the automatic sprite's guess from its name. */
export function foeKindOf(
  t: Table,
  tok: { name: string; kind?: string; sheet?: string },
  pool: Creature[]
): { kind: FoeKind; name: string } | null {
  if (tok.kind === 'object') return null
  const sheet = tok.sheet ? t.sheets.find(tok.sheet) : undefined
  // the library creature behind a 2e sheet: "Creature 3: Ogre Warrior (large, giant, humanoid)"
  const fromSub = /^Creature\s+[–-]?\d+:\s*(.+?)\s*\((.*)\)\s*$/.exec(sheet?.subtitle ?? '')
  const libName = fromSub?.[1]
  const traits = String(sheet?.values?.creature_traits ?? fromSub?.[2] ?? '')
  const name = libName ?? tok.name
  const byKind = kindOfType(tok.kind)
  if (byKind) return { kind: byKind, name }
  if (traits.trim()) return { kind: kindOfDrawType(pf2eType(traits.split(/,\s*/))), name }
  const lib = pool.find((c) => c.name.toLowerCase() === bare(name)) ?? pool.find((c) => c.name.toLowerCase() === bare(tok.name))
  if (lib) return { kind: kindOfDrawType(lib.type), name: lib.name }
  const fromSubtitle = kindOfType(sheet?.subtitle)
  if (fromSubtitle) return { kind: fromSubtitle, name }
  const r = autoRecipe({ name: tok.name })
  if (r.template === 'person') {
    if (/undead/.test(r.reason)) return { kind: 'undead', name }
    if (r.options?.body === 'construct' || r.options?.body === 'empty') return { kind: 'construct', name }
    return { kind: 'people', name }
  }
  if (r.template === 'animal') return { kind: 'beast', name }
  return { kind: kindOfType(r.template) ?? 'monster', name }
}

/**
 * After initiative starts: record the fight (the kinds of foe on the enemy side) and return a short nudge when
 * recent fights lean on one kind ('' when the mix is fine). Never throws: a fight always starts.
 */
export async function fightStarted(t: Table, rules: RulesLibrary | null | undefined): Promise<string> {
  try {
    const c = t.combat.current
    if (!c?.active) return ''
    return await withLedger(t, rules, (h, pool) => {
      const kinds: FoeKind[] = []
      const names: string[] = []
      for (const e of c.entries) {
        const tok = e.tokenId ? t.scenes.findToken(e.tokenId) : undefined
        if (tok) {
          if (tok.owner === 'player') continue
          const sheet = tok.sheet ? t.sheets.find(tok.sheet) : undefined
          if (sheet && sheet.kind !== 'npc') continue
          if ((tok.side ?? 'enemy') !== 'enemy') continue
          const k = foeKindOf(t, tok, pool)
          if (!k) continue
          kinds.push(k.kind)
          if (!names.includes(k.name)) names.push(k.name)
        } else {
          // a name with no token: only library creatures count (it may be a party member typed by name)
          const lib = pool.find((x) => x.name.toLowerCase() === bare(e.name))
          if (!lib) continue
          kinds.push(kindOfDrawType(lib.type))
          if (!names.includes(lib.name)) names.push(lib.name)
        }
      }
      if (!kinds.length) return ''
      recordFight(h, { kinds, names }, new Date().toISOString())
      return varietyNudge(h)
    })
  } catch {
    return ''
  }
}

// ------------------------------------------------------------------------------------------ GM tools

export async function gmVariety(t: Table, rules: RulesLibrary | null | undefined): Promise<string> {
  return withLedger(t, rules, (h) => varietyReport(h))
}

export interface PlanArgs {
  foes: string
  mind?: Mind
  count?: number
}

export async function gmEnemyPlan(t: Table, rules: RulesLibrary | null | undefined, a: PlanArgs): Promise<string> {
  if (!a.foes.trim()) throw new TableError('Say who the plan is for ("the smuggler crew and their dogs").')
  const report = await partyReport(t, partySheets(t), false)
  return withLedger(t, rules, (h, pool) => {
    let mind = a.mind
    if (!mind) {
      const lib = pool.find((c) => a.foes.toLowerCase().includes(c.name.toLowerCase()))
      mind = mindOf(lib ? kindOfDrawType(lib.type) : (kindOfType(a.foes) ?? 'people'))
    }
    const [first, second] = drawPlan(h, { mind, count: a.count }, rng)
    recordPlan(h, first, a.foes, new Date().toISOString())
    return [planText(first, second, mind), report].filter(Boolean).join('\n\n')
  })
}

export interface QuestArgs {
  terrain?: string
  choose?: number
  title?: string
}

/** Two library creatures of the opposition's kinds that fit the party's level (and the terrain, if given). */
function foesFor(t: Table, pool: Creature[], kinds: FoeKind[], terrain: Terrain | null): string[] {
  if (!kinds.length || !pool.length) return []
  const levels = partyLevels(t)
  if (!levels.length) return []
  const pf = t.family() === 'pf2e'
  const priced = pf ? pf2eForParty(pool, levels) : pool
  const pl = pf ? pf2ePartyLevel(levels) : Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)
  const fits = priced.filter((c) => {
    if (!kinds.includes(kindOfDrawType(c.type)) || c.people) return false
    if (c.cr < (pf ? pl - 1 : Math.max(0.25, pl / 4)) || c.cr > pl + (pf ? 3 : 2)) return false
    return !terrain || ringOf(c, terrain) !== null
  })
  const out: string[] = []
  const left = [...fits]
  while (out.length < 2 && left.length) {
    const c = left.splice(Math.floor(rng() * left.length), 1)[0]
    if (!out.some((n) => n.split(' ').pop() === c.name.split(' ').pop())) out.push(`${c.name} (${pf ? 'creature' : 'CR'} ${c.cr})`)
  }
  return out
}

export async function gmDrawQuest(t: Table, rules: RulesLibrary | null | undefined, a: QuestArgs): Promise<string> {
  let terrain: Terrain | null = null
  if (a.terrain?.trim()) {
    try {
      terrain = parseTerrain(a.terrain)
    } catch {
      terrain = null
    }
  }
  return withLedger(t, rules, async (h, pool) => {
    const at = new Date().toISOString()
    if (a.choose !== undefined) {
      const rec = chooseQuest(h, a.choose, at, a.title)
      if (!rec) throw new TableError('There is no drawn seed with that number. Draw seeds first with draw_quest (no choose).')
      return `Recorded: ${rec.title}. Later draws keep away from this kind of job for a while.`
    }
    const seeds = drawQuests(h, rng)
    for (const s of seeds) s.foes = foesFor(t, pool, s.opposition.kinds, terrain)
    h.questDraft = { at, seeds: seeds.map((s) => ({ job: s.job.id, opposition: s.opposition.id, title: questTitle(s) })) }
    // Very rarely another Summoner is in one of them (a house rule): the rival, or whoever asks.
    const rival = seeds.find((s) => s.opposition.id === 'rival')
    const summoner = await bringSummoner(t, rival ? 'rival' : 'patron', averageLevel(partyLevels(t)))
    if (!summoner) return questText(seeds)
    const seed = rival ?? seeds[Math.floor(rng() * seeds.length)]
    if (!rival) seed.patron = 'a Summoner (below)'
    return `${questText(seeds)}\n\nA rare thing: in seed ${seeds.indexOf(seed) + 1}, ${rival ? 'the rival is' : 'the one who asks is'} another Summoner. If you choose another seed, they wait for a later day.\n${summonerText(summoner)}`
  })
}

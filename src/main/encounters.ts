import path from 'node:path'
import { promises as fs } from 'node:fs'
import { randomInt } from 'node:crypto'
import { atomicWriteJson, exists, readText } from './fileStore'
import { readJsonl } from './eventLog'
import type { Table } from './table'
import type { RulesLibrary } from './rules'
import type { Sheet } from '../shared/sheet'
import { TableError } from './jsonStore'
import { isBonded, lonePc, partyReport, partySheets, presentSheets } from './partyReport'
import { matchCreature } from '../shared/creatureArt'
import {
  bossCandidates,
  buildPf2ePool,
  buildPool,
  difficultyWord,
  crLabel,
  drawEncounter,
  emptyHistory,
  familyOf,
  parseTerrain,
  pf2eForParty,
  pf2eBudget,
  recordEncounter,
  seedHistory,
  xpBudget,
  type BestiaryData,
  type Climate,
  type Creature,
  type Difficulty,
  type DrawOptions,
  type Encounter,
  type EncounterHistory,
  type EncounterSystem,
  type IndexEntry,
  type Purpose,
  type Season
} from '../shared/encounters'
import { bringSummoner, summonerText } from './summoners'
import { pairWorth } from '../shared/summoners'
import { drawPlan, kindOfDrawType, mindOf, planText, recordPlan } from '../shared/variety'

// The encounter draw, wired to the open campaign: the monster pool from the player's rules library,
// the bestiary data the app ships with, the party's levels from the sheets, and the history file.

export const HISTORY_FILE = path.join('encounters', 'history.json')

/** Real randomness for the draw (the GM never sees the rolls, nor does the player). */
const rng = (): number => randomInt(0, 2 ** 32) / 2 ** 32

interface PoolCache {
  key: string
  pool: Creature[]
  data: BestiaryData
}
let cache: PoolCache | null = null

async function mtime(file: string): Promise<number> {
  try {
    return (await fs.stat(file)).mtimeMs
  } catch {
    return 0
  }
}

const EMPTY_DATA: BestiaryData = { habitats: {}, tropical: [], hot: [], cold: [], exclude: [], families: {}, familyPrefixes: [] }

/** The bestiary data file: the system's own, or the app's 5e 2024 one. */
function bestiaryFile(t: Table): string | null {
  const dir = t.systemDir()
  return dir ? path.join(dir, 'bestiary.json') : null
}

export async function loadPool(t: Table, rules: RulesLibrary | null | undefined): Promise<{ pool: Creature[]; data: BestiaryData }> {
  if (!rules) throw new TableError('The encounter draw needs your rules library (Settings: rules folder), and none is open.')
  const index = path.join(rules.root, 'index', 'entries.jsonl')
  const bfile = bestiaryFile(t)
  const key = `${index}:${await mtime(index)}|${bfile}:${bfile ? await mtime(bfile) : 0}`
  if (cache?.key === key) return cache
  let data = EMPTY_DATA
  if (bfile && (await exists(bfile))) {
    try {
      data = { ...EMPTY_DATA, ...(JSON.parse(await readText(bfile)) as Partial<BestiaryData>) }
    } catch (err) {
      throw new TableError(`The bestiary file ${bfile} could not be read: ${(err as Error).message}`)
    }
  }
  const entries: IndexEntry[] = []
  for (const line of (await readText(index)).split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line) as IndexEntry
      if (e && (e.kind === 'monster' || e.kind === 'creature') && typeof e.name === 'string') entries.push(e)
    } catch {
      // a damaged line: skip it
    }
  }
  const pf = t.family() === 'pf2e'
  cache = { key, pool: pf ? buildPf2ePool(entries, data) : buildPool(entries.filter((e) => e.kind === 'monster'), data), data }
  return cache
}

// ------------------------------------------------------------------------------------------ history

const queues = new Map<string, Promise<unknown>>()

/** Read-modify-write the campaign's encounter history, one change at a time. */
export async function withHistory<T>(t: Table, pool: Creature[], data: BestiaryData, fn: (h: EncounterHistory) => T | Promise<T>): Promise<T> {
  const file = path.join(t.dir, HISTORY_FILE)
  const run = async (): Promise<T> => {
    let h: EncounterHistory
    if (await exists(file)) {
      try {
        h = { ...emptyHistory(), ...(JSON.parse(await readText(file)) as Partial<EncounterHistory>) }
      } catch {
        h = emptyHistory()
      }
    } else {
      // First use: fill it from what the table log says the party has fought.
      const lines = await readJsonl<{ time?: string; kind?: string; text?: string }>(path.join(t.dir, 'logs', 'table-log.jsonl'))
      h = seedHistory(lines, pool, data, new Date().toISOString())
    }
    const out = await fn(h)
    await atomicWriteJson(file, h)
    return out
  }
  const prev = queues.get(file) ?? Promise.resolve()
  const p = prev.then(run, run)
  queues.set(
    file,
    p.catch(() => undefined)
  )
  return p
}

// ------------------------------------------------------------------------------------------ party

/** Levels of the player's character and the companions (every companion counts as a full character). */
export function partyLevels(t: Table, sheets: Sheet[] = partySheets(t)): number[] {
  const out: number[] = []
  for (const s of sheets) {
    if (isBonded(s)) continue
    const fromClasses = (s.classes ?? []).reduce((n, c) => n + c.level, 0)
    const v = Number(s.values.level)
    const fromSub = Number(/Level\s+(\d+)/i.exec(s.subtitle ?? '')?.[1] ?? 0)
    const lvl = fromClasses || (Number.isFinite(v) && v > 0 ? v : 0) || fromSub || 1
    out.push(Math.min(20, Math.max(1, Math.round(lvl))))
  }
  return out
}

export const averageLevel = (levels: number[]): number => Math.max(1, Math.round(levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length)))

/** Creature names from region bestiary tables (tag "bestiary" or "creatures") whose title or tags match the region. */
export async function regionCreatures(t: Table, region: string | undefined): Promise<{ names: string[]; tables: string[] }> {
  if (!region?.trim()) return { names: [], tables: [] }
  await t.randomTables.refresh()
  const words = region.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []
  const tables = t.randomTables.all().filter((x) => {
    if (!x.tags.some((g) => /bestiary|creature|monster|beast/.test(g))) return false
    const hay = `${x.title} ${x.group} ${x.tags.join(' ')}`.toLowerCase()
    return words.some((w) => hay.includes(w))
  })
  const names = new Set<string>()
  for (const x of tables)
    for (const r of x.rows)
      for (const part of r.text.split(/,|;|\bor\b|\band\b|\+/)) {
        const n = part.replace(/\(.*?\)/g, '').replace(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b|\b\d+\b/g, '').replace(/[^A-Za-z' -]/g, ' ').replace(/\s+/g, ' ').trim()
        if (n.length > 2) names.add(n.toLowerCase().replace(/(wolves)$/, 'wolf').replace(/s$/, ''))
      }
  return { names: [...names], tables: tables.map((x) => x.title) }
}

// ------------------------------------------------------------------------------------------ the GM tool

export interface DrawArgs {
  terrain: string
  season?: Season
  climate?: Climate
  region?: string
  difficulty?: Difficulty
  purpose?: Purpose
  setting?: string
  present?: string[]
  party_levels?: number[]
  reroll?: string
  serves?: string
}

const ago = (iso: string): number => Date.now() - Date.parse(iso)

const systemOf = (t: Table): EncounterSystem => (t.family() === 'pf2e' ? 'pf2e' : 'dnd5e')

function creatureLine(c: Creature, count: number, system: EncounterSystem = 'dnd5e'): string {
  const sprite = matchCreature(c.name)
  const s = c.summary.length > 220 ? `${c.summary.slice(0, 217)}…` : c.summary
  const spriteText = sprite && sprite.template !== 'animal' ? ` (it has its own ${sprite.template} sprite)` : ' (automatic sprite)'
  if (system === 'pf2e')
    return (
      `- ${count} × ${c.name} (creature ${c.cr}, ${c.xp} XP each; ${c.size} ${c.type}${c.rarity && c.rarity !== 'common' ? `, ${c.rarity}` : ''}; ${c.book}). Read it: ${c.where}\n` +
      `  ${s}\n` +
      `  Sheet and token: npc_from_library creature: "${c.name}" (weak/elite if you need it), then add_token with that sheet${spriteText}.`
    )
  return (
    `- ${count} × ${c.name} (CR ${crLabel(c.cr)}, ${c.xp.toLocaleString('en-GB')} XP each; ${c.size} ${c.type}; ${c.book}). Read it: ${c.where}\n` +
    `  ${s}\n` +
    `  Token: add_token with monster: "${c.name}"${spriteText}.`
  )
}

function encounterText(e: Encounter, terrain: string, levels: number[], notes: string[], system: EncounterSystem = 'dnd5e'): string {
  const ringText = e.ring === 'home' ? 'lives here' : e.ring === 'neighbours' ? 'from nearby, or travelling through' : 'out of place here'
  const lines = [
    `Encounter drawn (${terrain}; ${difficultyWord(e.difficulty, system)} for ${levels.length} characters of level ${levels.join(', ')}: ${e.xp.toLocaleString('en-GB')} XP of a ${e.budget.toLocaleString('en-GB')} XP budget). Shape: ${e.shape}; ${ringText}.`,
    ...e.groups.map((g) => creatureLine(g.creature, g.count, system)),
    `What they are doing: ${e.activity}.`
  ]
  if (e.why) lines.push(`Why it might be here: ${e.why}. Give it a reason that fits the story.`)
  if (e.fromRegion) lines.push("From the region's own creature list.")
  if (e.fromSetting) lines.push('Nudged by your setting words.')
  lines.push(...notes)
  lines.push(
    'Keep what was rolled: make it fit the place and the story, numbers included (fewer is fine if the story needs it; never swap the creature for something familiar). ' +
      'Read the full stat block before running an unfamiliar creature. Not every encounter must be a fight. ' +
      'If it truly breaks the story, or is a bad matchup for who is there and what they have left, you may reroll ONCE: draw_encounter with the same terrain and reroll: "<why>".'
  )
  return lines.join('\n')
}

export async function gmDrawEncounter(t: Table, rules: RulesLibrary | null | undefined, a: DrawArgs): Promise<string> {
  const { pool: base, data } = await loadPool(t, rules)
  if (!base.length) throw new TableError('No monsters could be read from the rules library index.')
  // Only those who are really there count: a companion who went home can't help.
  const party = partySheets(t)
  const others = party.filter((s) => s !== lonePc(party))
  if (!a.present && !a.party_levels?.length && others.some((s) => !isBonded(s)))
    throw new TableError(`Say who is really there: present: [${others.map((s) => `"${s.name}"`).join(', ')}], leaving out anyone who is not with them right now ([] if the player character is alone).`)
  const here = a.present ? presentSheets(t, a.present) : party
  const levels = a.party_levels?.length ? a.party_levels : partyLevels(t, here)
  if (!levels.length) throw new TableError('There are no pc or companion sheets to size the encounter by. Give party_levels, e.g. [5, 5, 4].')
  const system = systemOf(t)
  // 2e prices each creature by its level against the party's.
  const pool = system === 'pf2e' ? pf2eForParty(base, levels) : base
  let terrain
  try {
    terrain = parseTerrain(a.terrain)
  } catch (err) {
    throw new TableError((err as Error).message)
  }
  const region = await regionCreatures(t, a.region)
  const report = await partyReport(t, here, !!a.present)
  const notes: string[] = []
  if (a.region && !region.tables.length) notes.push(`(No bestiary table matches the region "${a.region}"; a world or campaign table tagged "bestiary" with that name in its title would be favoured.)`)
  const opts: DrawOptions = { system, terrain, levels, difficulty: a.difficulty, climate: a.climate, season: a.season, purpose: a.purpose, setting: a.setting, region: region.names, serves: a.serves }

  if (a.purpose === 'boss') {
    return withHistory(t, pool, data, (h) => {
      const cands = bossCandidates(pool, h, opts, rng)
      if (!cands.length) throw new TableError('No boss candidates fit this party and terrain. Choose the boss yourself and mark it with story_foe.')
      const budget = system === 'pf2e' ? pf2eBudget(levels, 'high') : xpBudget(levels, 'high')
      return [
        `Boss candidates (${terrain.label}; ${system === 'pf2e' ? 'severe' : 'High'} budget ${budget.toLocaleString('en-GB')} XP for levels ${levels.join(', ')}), none of them met before. Pick the one that fits the story best:`,
        ...cands.map((c) => creatureLine(c, 1, system)),
        'Then follow the boss rules in your brief: set its stats before the fight (boss actions, more hit points if the party can burst it down, a contingency, phases), ' +
          'give it followers with draw_encounter purpose "guards", and mark it with story_foe so it is not flagged when you place it.',
        report
      ].filter(Boolean).join('\n')
    })
  }

  // Very rarely it is no creature at all but another Summoner (a house rule). A reroll or a villain's help never is.
  const purpose = a.purpose ?? 'travel'
  const summoner = a.reroll === undefined && !a.serves && (purpose === 'travel' || purpose === 'ambush') ? await bringSummoner(t, purpose === 'ambush' ? 'foe' : 'traveller', averageLevel(levels)) : null
  if (summoner) {
    const at = new Date().toISOString()
    await withHistory(t, pool, data, (h) => {
      h.encounters.push({ at, source: 'draw', families: ['summoner'], types: ['Humanoid'], names: ['Summoner'], terrain: terrain.label })
      h.draws = [...h.draws, { id: `enc-${Date.now().toString(36)}`, at, families: ['summoner'], names: ['Summoner'], rerolled: false }].slice(-10)
    })
    const { xp } = pairWorth(summoner.level)
    const moderate = xpBudget(levels, 'moderate')
    return [
      `Encounter drawn (${terrain.label}): not a creature this time, but another Summoner with their eidolon, a rare thing. ${purpose === 'ambush' ? 'They mean the party harm, for a reason of their own.' : 'It need not be a fight: make it a meeting worth remembering.'}`,
      summonerText(summoner),
      `If it comes to a fight, the two count together: ${xp.toLocaleString('en-GB')} XP against a moderate budget of ${moderate.toLocaleString('en-GB')} for this party.`,
      report
    ].filter(Boolean).join('\n\n')
  }

  return withHistory(t, pool, data, (h) => {
    if (a.reroll !== undefined) {
      const last = h.draws[h.draws.length - 1]
      if (!last || ago(last.at) > 3 * 3600 * 1000) throw new TableError('There is no recent draw to reroll.')
      if (last.rerolled) throw new TableError('That draw was already rerolled once. Keep what came up and make it fit.')
      if (!a.reroll.trim()) throw new TableError('Say why the draw breaks the story or is a bad matchup: reroll: "<reason>".')
      const i = h.encounters.map((e) => e.source === 'draw' && e.at === last.at).lastIndexOf(true)
      if (i >= 0) h.encounters.splice(i, 1)
      h.draws.pop()
      const lp = h.plans[h.plans.length - 1]
      if (lp && lp.at === last.at) h.plans.pop()
    }
    const e = drawEncounter(pool, h, opts, rng)
    if (!e) throw new TableError('Nothing in the library fits that terrain and party. Try a broader terrain.')
    const id = `enc-${Date.now().toString(36)}`
    const at = new Date().toISOString()
    recordEncounter(h, e, terrain.label, id, at)
    if (a.reroll !== undefined) {
      const d = h.draws[h.draws.length - 1]
      d.rerolled = true
      ;(d as typeof d & { rerollReason?: string }).rerollReason = a.reroll.trim()
      notes.push(`(Rerolled: ${a.reroll.trim()}. This one stands.)`)
    }
    // The enemy's plan for this encounter, away from the plans used lately.
    const lead = e.groups[0].creature
    const mind = mindOf(kindOfDrawType(lead.type))
    const [first, second] = drawPlan(h, { mind, count: e.groups.reduce((n, g) => n + g.count, 0) }, rng)
    recordPlan(h, first, e.groups.map((g) => g.creature.name).join(' + '), at)
    notes.push(planText(first, second, mind))
    return [encounterText(e, terrain.label, levels, notes, system), report].filter(Boolean).join('\n\n')
  })
}

// ------------------------------------------------------------------------------------------ story foes and the check

export async function gmStoryFoe(t: Table, rules: RulesLibrary | null | undefined, a: { name: string; reason?: string; remove?: boolean }): Promise<string> {
  const { pool, data } = await loadPool(t, rules)
  const lib = pool.find((c) => c.name.toLowerCase() === a.name.trim().toLowerCase())
  const family = lib?.family ?? familyOf(a.name.replace(/\s*#?\d+$/, ''), data)
  return withHistory(t, pool, data, (h) => {
    if (a.remove) {
      const before = h.storyFoes.length
      h.storyFoes = h.storyFoes.filter((f) => f.family !== family && f.name.toLowerCase() !== a.name.trim().toLowerCase())
      return before === h.storyFoes.length ? `${a.name} was not a story foe.` : `${a.name} is no longer a story foe.`
    }
    if (!a.reason?.trim()) throw new TableError('Give the story reason (who they are to the story, why they come back).')
    h.storyFoes = h.storyFoes.filter((f) => f.family !== family)
    h.storyFoes.push({ name: a.name.trim(), family, reason: a.reason.trim(), at: new Date().toISOString() })
    return `${a.name} (family "${family}") is a story foe: placing them never needs a draw. Story foes now: ${h.storyFoes.map((f) => f.name).join(', ')}.`
  })
}

export interface TokenFactsForCheck {
  name: string
  monster?: string
  side?: string
  owner?: string
  sheet?: string
  npc?: string
  story?: string
}

/**
 * add_token's check: a hostile library creature that was not drawn (and is not a story foe) still goes in,
 * but the GM gets a reminder and the history marks it hand-picked. Returns the note for the GM ('' when fine).
 */
export async function encounterCheck(t: Table, rules: RulesLibrary | null | undefined, f: TokenFactsForCheck): Promise<string> {
  if (!rules) return ''
  if (f.owner === 'player' || f.sheet || f.npc) return ''
  if (f.side && f.side !== 'enemy') return ''
  let loaded
  try {
    loaded = await loadPool(t, rules)
  } catch {
    return ''
  }
  const { pool, data } = loaded
  const bare = (s: string): string => s.trim().toLowerCase().replace(/\s*#?\d+$/, '').trim()
  const byName = (s: string): Creature | undefined => pool.find((c) => c.name.toLowerCase() === bare(s))
  const c = (f.monster ? byName(f.monster) : undefined) ?? byName(f.name)
  const aliasFamily = data.families[bare(f.monster ?? f.name)]
  const family = c?.family ?? aliasFamily
  if (!family) return ''
  const name = c?.name ?? f.monster ?? f.name
  return withHistory(t, pool, data, (h) => {
    if (h.storyFoes.some((s) => s.family === family)) return ''
    if (h.draws.slice(-3).some((d) => d.families.includes(family) && ago(d.at) < 12 * 3600 * 1000)) return ''
    const last = h.encounters[h.encounters.length - 1]
    const at = new Date().toISOString()
    if (f.story?.trim()) {
      if (!(last && last.source === 'hand' && ago(last.at) < 3600 * 1000 && last.families.includes(family)))
        h.encounters.push({ at, source: 'hand', families: [family], types: c ? [c.type] : [], names: [name], terrain: `story: ${f.story.trim()}` })
      return ''
    }
    if (last && last.source === 'hand' && ago(last.at) < 3600 * 1000) {
      // The same hand-picked group (Yeti 1, Yeti 2…): one reminder is enough.
      if (last.families.includes(family)) return ''
      last.families.push(family)
      last.names.push(name)
      if (c && !last.types.includes(c.type)) last.types.push(c.type)
    } else {
      h.encounters.push({ at, source: 'hand', families: [family], types: c ? [c.type] : [], names: [name] })
    }
    return (
      ` Note: ${name} was not drawn. Creatures for an encounter come from draw_encounter, so the party meets the whole bestiary ` +
      `instead of the same few. If this is a planned story foe (or a friendly creature), say so with story: "<reason>" (or story_foe); otherwise draw the next encounter.`
    )
  })
}

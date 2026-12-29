import path from 'node:path'
import { randomInt } from 'node:crypto'
import { atomicWriteJson, exists, readText } from './fileStore'
import { houseRule } from './houseRules'
import { TableError } from './jsonStore'
import { loadClasses } from './levelUpService'
import { isBonded } from './partyReport'
import { campaignSession } from './powers'
import type { Table } from './table'
import { eidolonContext } from '../shared/eidolon'
import type { EidolonRecord } from '../shared/eidolonRules'
import {
  EIDOLON_BONDS,
  EIDOLON_LOOKS,
  comesNow,
  drawEidolon,
  drawPerson,
  emptySummoners,
  gapPassed,
  pickAspects,
  summonerCha,
  summonerLevel,
  waiting,
  type KnownEidolon,
  type SummonerRecord,
  type SummonerRole,
  type SummonersFile
} from '../shared/summoners'

// Other Summoners for the open campaign (house rule "otherSummoners"). What was drawn is kept in
// gm-secrets/summoners.json: the window never shows it.

export const SUMMONERS_FILE = path.join('gm-secrets', 'summoners.json')

const rng = (): number => randomInt(0, 2 ** 32) / 2 ** 32
const queues = new Map<string, Promise<unknown>>()

/** Read-modify-write, one change at a time. A damaged file is an error, never silently started afresh. */
async function withSummoners<T>(t: Table, fn: (f: SummonersFile) => T | Promise<T>): Promise<T> {
  const file = path.join(t.dir, SUMMONERS_FILE)
  const run = async (): Promise<T> => {
    let f = emptySummoners()
    if (await exists(file)) {
      try {
        f = JSON.parse(await readText(file)) as SummonersFile
      } catch {
        throw new TableError(`${SUMMONERS_FILE} is not valid JSON. Repair it before drawing another Summoner.`)
      }
      if (!Array.isArray(f?.summoners)) throw new TableError(`${SUMMONERS_FILE} has no list of summoners.`)
    }
    const before = JSON.stringify(f)
    const out = await fn(f)
    if (JSON.stringify(f) !== before) await atomicWriteJson(file, f)
    return out
  }
  const p = (queues.get(file) ?? Promise.resolve()).then(run, run)
  queues.set(file, p.catch(() => undefined))
  return p
}

/** The eidolons that have a sheet: the player's own and the GM's. */
function knownEidolons(t: Table): KnownEidolon[] {
  return t.sheets
    .list()
    .filter((s) => s.eidolon || (isBonded(s) && /eidolon/i.test(s.subtitle ?? '')))
    .map((s) => {
      const master = s.eidolon?.master ? t.sheets.find(s.eidolon.master) : undefined
      const bond = s.eidolon?.summoner?.bond ?? master?.classes?.find((c) => c.id === s.eidolon?.classId)?.subclass
      return { form: s.eidolon?.form ?? '', ...(bond ? { bond } : {}), text: [s.name, s.subtitle, s.notes, s.gmNotes, s.tokenLook].filter(Boolean).join(' ') }
    })
}

async function draw(t: Table, f: SummonersFile, role: SummonerRole, partyLevel: number, extra: { why?: string; sameAs?: string } = {}): Promise<SummonerRecord> {
  const lib = await loadClasses(t)
  const rules = lib.get('summoner')?.eidolon
  if (!rules || !t.sheets.system) throw new TableError('This campaign has no Summoner class with Eidolon rules.')
  const like = extra.sameAs ? f.summoners.find((s) => s.id === extra.sameAs) : undefined
  if (extra.sameAs && !like) throw new TableError(`There is no Summoner "${extra.sameAs}". See draw_summoner list: true.`)
  const got = drawEidolon(f, knownEidolons(t), rules.forms.map((x) => x.id), EIDOLON_BONDS.filter((b) => rules.bonds[b]), rng)
  const look = like ? EIDOLON_LOOKS.find((l) => l.id === like.look) : got?.look
  const bond = like?.bond ?? got?.bond
  if (!look || !bond) throw new TableError('Every eidolon in the app has been used in this campaign. Make up a new one, unlike any in draw_summoner list: true.')
  const level = summonerLevel(role, partyLevel, rng)
  const rec: EidolonRecord = { classId: 'summoner', form: look.form, summoner: { level, cha: summonerCha(level), bond }, aspects: [] }
  const ctx = eidolonContext(rec, undefined, t.sheets.system, lib)
  let n = f.summoners.length + 1
  while (f.summoners.some((s) => s.id === `summoner-${n}`)) n++
  const s: SummonerRecord = {
    id: `summoner-${n}`,
    at: new Date().toISOString(),
    session: campaignSession(t),
    look: look.id,
    form: look.form,
    bond,
    level,
    role,
    person: drawPerson(role, rng),
    aspects: ctx ? pickAspects(look, rec, ctx).flatMap((a) => (a.rank > 1 ? [`${a.id} x${a.rank}`] : [a.id])) : [],
    ...(extra.why ? { why: extra.why } : {}),
    ...(extra.sameAs ? { sameAs: extra.sameAs } : {})
  }
  f.summoners.push(s)
  return s
}

/** The app's own rare chance, for the encounter and quest draws. Null nearly always; it never spoils the draw. */
export async function bringSummoner(t: Table, role: SummonerRole, partyLevel: number, random = rng): Promise<SummonerRecord | null> {
  const pace = houseRule(t, 'otherSummoners')
  if (!pace) return null
  try {
    return await withSummoners(t, async (f) => {
      const session = campaignSession(t)
      if (!comesNow(f, pace, session, Date.now(), random)) return null
      const left = waiting(f, role)
      if (!left) return draw(t, f, role, partyLevel)
      left.at = new Date().toISOString()
      left.session = session
      return left
    })
  } catch {
    return null
  }
}

const aspectArg = (a: string): string => {
  const m = /^(.*) x(\d+)$/.exec(a)
  return m ? `{"aspect": "${m[1]}", "rank": ${m[2]}}` : `"${a}"`
}

/** The Summoner as the GM reads it, with the call that makes the eidolon's sheet. */
export function summonerText(s: SummonerRecord): string {
  const look = EIDOLON_LOOKS.find((l) => l.id === s.look)
  const bond = s.bond.replace(/-/g, ' ').replace(/\b(bond|the|of)\b/g, '').trim()
  return [
    `${s.name ?? 'The Summoner'} (id ${s.id}, level ${s.level}, ${s.role}): ${s.person}.`,
    `${s.eidolon ?? 'The eidolon'} (${s.form}${s.level >= 3 ? `, Bond of the ${bond.charAt(0).toUpperCase()}${bond.slice(1)}` : ''}): ${look?.text ?? s.look}.`,
    'Fit them to this place and people, choose names (name_check), and change a detail that clashes with the world. The rest is yours to play.',
    `Only if its numbers matter: eidolon do: "setup", name: "<its name>", form: "${s.form}", summoner: {"level": ${s.level}, "cha": ${summonerCha(s.level)}${s.level >= 3 ? `, "bond": "${s.bond}"` : ''}}, aspects: [${s.aspects.map(aspectArg).join(', ')}]` +
      `${s.form === 'humanoid' ? ', skill: "<any one skill>", weapon: "<one that suits it>"' : ''}.`,
    `When the party has met them: draw_summoner id: "${s.id}", met: true, name, eidolon.`
  ].join('\n')
}

export interface SummonerArgs {
  role?: SummonerRole
  why?: string
  same_as?: string
  id?: string
  met?: boolean
  name?: string
  eidolon?: string
  list?: boolean
}

export async function gmDrawSummoner(t: Table, a: SummonerArgs, partyLevel: number): Promise<string> {
  return withSummoners(t, async (f) => {
    if (a.list) {
      if (!f.summoners.length) return 'No other Summoners yet.'
      return f.summoners.map((s) => `- ${s.id}: ${s.name ?? 'unnamed'} and ${s.eidolon ?? 'their eidolon'} (${EIDOLON_LOOKS.find((l) => l.id === s.look)?.text ?? s.look}). ${s.met ? `Met${s.met.session !== null ? ` in session ${s.met.session}` : ''}.` : 'Not met yet.'}`).join('\n')
    }
    if (a.id) {
      const s = f.summoners.find((x) => x.id === a.id)
      if (!s) throw new TableError(`There is no Summoner "${a.id}". See draw_summoner list: true.`)
      if (a.name?.trim()) s.name = a.name.trim()
      if (a.eidolon?.trim()) s.eidolon = a.eidolon.trim()
      // Only the first meeting counts; seeing them again doesn't hold the next stranger back.
      if (a.met && !s.met) s.met = { at: new Date().toISOString(), session: campaignSession(t) }
      return a.met || a.name || a.eidolon ? `Kept: ${s.name ?? s.id}${s.eidolon ? ` and ${s.eidolon}` : ''}${s.met ? ', met' : ''}.` : summonerText(s)
    }
    const role = a.role ?? 'traveller'
    const why = a.why?.trim()
    if (!why) {
      const pace = houseRule(t, 'otherSummoners')
      if (!pace) throw new TableError('"Other Summoners in the world" is off in this campaign. If the story truly calls for one, say why.')
      if (!gapPassed(f, pace, campaignSession(t), Date.now())) throw new TableError('Too soon after the last Summoner: they are rare, and meeting one is noteworthy. If the story truly calls for one now, say why.')
      const left = waiting(f, role)
      if (left && !a.same_as) return `Drawn earlier and not met yet:\n${summonerText(left)}`
    }
    return summonerText(await draw(t, f, role, partyLevel, { why, sameAs: a.same_as }))
  })
}

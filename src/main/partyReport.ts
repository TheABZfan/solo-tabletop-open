import path from 'node:path'
import type { Sheet } from '../shared/sheet'
import { readJsonl } from './eventLog'
import { TableError } from './jsonStore'
import type { Table } from './table'

// Who is really there and what they have left, put in front of the GM before a fight is chosen or placed, so it
// can weigh the matchup. For the GM only: the player never sees it.

/** Bound to one character and part of that class's own power (an eidolon, a familiar): not a party member of its own. */
const BONDED = /\beidolon\b|\bfamiliar\b|\banimal companion\b|\bbrass hound\b|\bhomunculus\b/i

export const isBonded = (s: Sheet): boolean => s.kind === 'companion' && BONDED.test(s.subtitle ?? '')

/** Every character that could be in the party: the player's, other players' and companions. */
export const partySheets = (t: Table): Sheet[] => t.sheets.list().filter((s) => s.kind === 'pc' || s.kind === 'companion')

/** The one player character, who is always there (undefined when there are several: then the GM names them). */
export function lonePc(party: Sheet[]): Sheet | undefined {
  const pcs = party.filter((s) => s.kind === 'pc')
  return pcs.length === 1 ? pcs[0] : undefined
}

/** The sheets of those who are there. A lone player character always is; a name that is nobody's is an error. */
export function presentSheets(t: Table, present: string[]): Sheet[] {
  const party = partySheets(t)
  const names = party.map((s) => s.name).join(', ')
  const here = new Set<string>()
  const pc = lonePc(party)
  if (pc) here.add(pc.id)
  for (const ref of present) {
    const key = ref.trim().toLowerCase()
    const s =
      party.find((x) => x.id.toLowerCase() === key || x.name.toLowerCase() === key) ??
      party.find((x) => x.name.toLowerCase().split(/\s+/)[0] === key)
    if (!s) throw new TableError(`"${ref}" is not in the party. In it: ${names}.`)
    here.add(s.id)
  }
  return party.filter((s) => here.has(s.id))
}

function leftOn(s: Sheet): { text: string; low: boolean } {
  const bits: string[] = []
  const down = s.hp.max > 0 && s.hp.current <= s.hp.max / 2
  bits.push(`HP ${s.hp.current}/${s.hp.max}${s.hp.temp ? ` (+${s.hp.temp} temporary)` : ''}`)
  const slots = s.resources.filter((r) => (r.kind === 'slot' || r.kind === 'pact') && r.max > 0)
  if (slots.length) bits.push(slots.map((r) => `${r.name} ${r.current}/${r.max}`).join(', '))
  const spent = s.resources.filter((r) => !slots.includes(r) && r.max > 0 && r.current < r.max && ['short', 'long', 'dawn', 'refocus'].includes(r.reset))
  if (spent.length) bits.push(`also used: ${spent.map((r) => `${r.name} ${r.current}/${r.max}`).join(', ')}`)
  if (s.conditions.length) bits.push(`conditions: ${s.conditions.join(', ')}`)
  const sum = (k: 'current' | 'max'): number => slots.reduce((n, r) => n + r[k], 0)
  const dry = slots.length > 0 && sum('current') <= sum('max') / 3
  const low = [down ? 'hurt' : '', dry ? 'nearly out of spells' : ''].filter(Boolean)
  return { text: `- ${s.name}${isBonded(s) ? ' (bonded to another character, not counted as one of the party)' : ''}: ${bits.join('; ')}${low.length ? `. LOW: ${low.join(' and ')}` : ''}`, low: low.length > 0 }
}

/** When the player's character last finished a long rest, by the table log ('' when it isn't there). */
async function lastRest(t: Table, name: string): Promise<string> {
  try {
    const log = (await readJsonl(path.join(t.dir, 'logs', 'table-log.jsonl'))) as { text?: string }[]
    let now = ''
    let atRest = ''
    let rested = false
    for (const { text } of log) {
      if (!text) continue
      const time = /It is now (.+?)\.?$/.exec(text)?.[1]
      if (time) now = time
      if (text.startsWith(`${name} finishes a long rest`)) {
        rested = true
        atRest = now
      }
    }
    if (!rested) return ''
    return `Last long rest: ${atRest || 'earlier'}${now && now !== atRest ? `; it is now ${now}` : ''}.`
  } catch {
    return ''
  }
}

/** The report itself. `sure`: the GM said who is there; otherwise it is asked to check. */
export async function partyReport(t: Table, here: Sheet[], sure: boolean): Promise<string> {
  if (!here.length) return ''
  const away = partySheets(t).filter((s) => !here.includes(s))
  const people = here.filter((s) => !isBonded(s))
  const left = here.map(leftOn)
  const player = here.find((s) => s.kind === 'pc') ?? people[0]
  const lines = [`THE PARTY RIGHT NOW (for you only)${sure ? '' : '. Leave out anyone who is not really with them'}:`, ...left.map((l) => l.text)]
  if (away.length) lines.push(`Not there: ${away.map((s) => s.name).join(', ')}.`)
  if (player) {
    const rest = await lastRest(t, player.name)
    if (rest) lines.push(rest)
  }
  if (people.length === 1) lines.push(`${people[0].name} is ALONE: nobody else can heal, draw attacks or get ${people[0].name} back up.`)
  if (player && player.hp.max > 0) lines.push(`In an ordinary fight, two average hits must not take ${player.name} from full (${player.hp.max} HP) to 0: keep an average hit under ${Math.ceil(player.hp.max / 2)}, extra damage included.`)
  lines.push('Weigh the matchup before the fight starts ("A fair matchup" in your instructions): can those who are there find it, hurt it, and last a few rounds with what they have left? If not, change it now.')
  return lines.join('\n')
}

const told = new WeakMap<Table, Map<string, number>>()

/** For add_token: the report once per map an hour, when a foe is placed outside combat ('' otherwise). */
export async function foePlacedReport(t: Table, f: { side?: string; monster?: string; owner?: string }): Promise<string> {
  if (f.owner === 'player' || (f.side ? f.side !== 'enemy' : !f.monster) || t.combat.current?.active || !t.scene) return ''
  const seen = told.get(t) ?? new Map<string, number>()
  told.set(t, seen)
  if (Date.now() - (seen.get(t.scene.id) ?? 0) < 3600 * 1000) return ''
  seen.set(t.scene.id, Date.now())
  const party = partySheets(t)
  const onMap = party.filter((s) => t.scene!.tokens.some((k) => k.sheet === s.id))
  const report = await partyReport(t, onMap.length ? onMap : party, onMap.length > 0)
  return report ? `\n\n${report}` : ''
}

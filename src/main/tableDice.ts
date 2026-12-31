import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { damageInWords } from '../shared/diceLook'
import { parseFormula, physicalDice, scoreFormula, type ParsedFormula } from '../shared/dice'
import type { DiceThrow, RollRecord } from '../shared/ipc'
import { appendJsonl, readJsonl } from './eventLog'
import { TRAY, throwDice, type Rng, type Thrower } from './dicePhysics'
import type { Table } from './table'

// Dice for the Table: rolling, the dice logs and the recent public rolls.

export interface RollRequest {
  formula: string
  reason?: string
  /** What it hurts with ("fire"), when the reason doesn't say it: the dice may look like it. */
  damage?: string
  /** Who rolls, when the reason doesn't begin with their name. Only somebody the player sees. */
  by?: string
}

const RECENT_ROLLS = 30

/** A short random id (rolls, initiative entries, GM paths). */
export function newId(): string {
  return randomBytes(6).toString('hex')
}

export class TableDice {
  /** The latest public rolls, oldest first. */
  recent: RollRecord[] = []

  constructor(
    private readonly rng: Rng,
    /** The app's worker thread: the physics runs there so the window and the GM's console don't stutter. */
    private readonly thrower?: Thrower
  ) {}

  /** Add a table or oracle result to one of the recent rolls. False if it isn't there. */
  annotate(id: string, patch: Pick<RollRecord, 'result' | 'tag'>): boolean {
    const r = this.recent.find((x) => x.id === id)
    if (!r) return false
    Object.assign(r, patch)
    return true
  }

  async load(dir: string): Promise<void> {
    this.recent = (await readJsonl<RollRecord>(path.join(dir, 'logs', 'dice.jsonl'))).slice(-RECENT_ROLLS)
  }

  /**
   * Roll one or more formulas in a single physical throw. Public throws are animated in
   * the window; secret ones are logged to gm-secrets/ and never sent to the window.
   */
  /** On-screen length of the latest throw, in ms. */
  lastThrowMs = 0

  async roll(t: Table, requests: RollRequest[], who: 'player' | 'gm', secret = false, opts: { cueId?: string; as?: string } = {}): Promise<RollRecord[]> {
    if (who === 'player') secret = false
    // The AI player rolling for one of its characters: the lines name the character, not the player.
    const roller = opts.as ?? t.playerName
    const parsed: ParsedFormula[] = requests.map((r) => parseFormula(r.formula))
    const dice = parsed.flatMap(physicalDice)
    const kinds = dice.map((d) => d.kind)
    const outcome = this.thrower ? await this.thrower(kinds) : throwDice(kinds, this.rng)
    const faces = outcome.dice.map((d) => d.value)
    const records: RollRecord[] = []
    let k = 0
    parsed.forEach((p, i) => {
      const n = physicalDice(p).length
      const scored = scoreFormula(p, faces.slice(k, k + n))
      k += n
      records.push({
        id: newId(),
        time: new Date().toISOString(),
        who,
        formula: scored.formula,
        reason: requests[i].reason?.trim() || undefined,
        terms: scored.terms,
        total: scored.total,
        breakdown: scored.breakdown,
        secret
      })
    })
    const logFile = secret ? path.join(t.dir, 'gm-secrets', 'dice.jsonl') : path.join(t.dir, 'logs', 'dice.jsonl')
    for (const r of records) await appendJsonl(logFile, r)
    if (!secret) {
      this.recent = [...this.recent, ...records].slice(-RECENT_ROLLS)
      const th: DiceThrow = {
        rollIds: records.map((r) => r.id),
        who,
        dice: parsed.flatMap((p, i) => {
          const list = physicalDice(p)
          const { reason, damage: said } = requests[i]
          const damage = said ?? (list.some((d) => d.kind === 'd20') ? undefined : damageInWords(reason))
          // More damage in the same throw doesn't name its roller again.
          const { companion, ...foe } = t.diceLooks.roller(t, requests[i].by ?? requests[0].reason)
          // The player or the AI player may roll for a companion too; what else is known of a roller is for the GM's dice.
          const by = { ...(companion ? { companion } : {}), ...(who === 'gm' ? foe : {}) }
          return list.map((d) => ({ ...d, ...(damage ? { damage } : {}), ...by }))
        }),
        values: faces,
        segments: outcome.segments,
        fps: 30,
        tray: TRAY,
        cueId: opts.cueId
      }
      // How long the window takes to show the throw (its dice play at real time).
      this.lastThrowMs = outcome.segments.reduce((n, sg) => n + ((sg.frames.length - 1) / 30) * 1000, 0)
      t.emit('throw', th)
      t.emit('change')
    }
    if (who === 'player') {
      for (const r of records) {
        await t.events.append(
          'roll',
          `${roller} rolled ${r.formula}${r.reason ? ` for ${r.reason}` : ''}: ${r.breakdown}.`
        )
        await t.logLine('player', 'roll', `${roller} rolls ${r.reason ? `${r.reason}: ` : ''}${r.breakdown}`)
      }
    }
    return records
  }
}

/** The natural d20 of a roll (the kept one with advantage or disadvantage). */
export function naturalD20(r: { terms: { dice: { sides: number; value: number; kept: boolean }[] }[] }): number | null {
  for (const term of r.terms) for (const d of term.dice) if (d.sides === 20 && d.kept) return d.value
  return null
}

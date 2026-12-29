import { houseRule } from './houseRules'
import type { Table } from './table'
import { loadClasses } from './levelUpService'
import { checkSheet, describeFindings, findingKey, type SheetFinding } from '../shared/sheetCheck'
import type { Sheet } from '../shared/sheet'
import { eidolonContext, eidolonProblems } from '../shared/eidolon'

// The sheet check on the main side: the class library for the campaign, then the shared check.

export interface CheckedSheet {
  sheet: Sheet
  findings: SheetFinding[]
}

/** Check these sheets (ids or names) against the rules the app knows. */
export async function checkSheets(t: Table, refs: string[]): Promise<CheckedSheet[]> {
  const sys = t.sheets.system
  if (!sys) return []
  const lib = sys.family === 'dnd5e' ? await loadClasses(t) : null
  const out: CheckedSheet[] = []
  for (const ref of refs) {
    const sheet = t.sheets.find(ref)
    if (!sheet) continue
    if (sheet.eidolon && lib) {
      // Its numbers follow from its Summoner and its aspects: only those can be wrong.
      const ctx = eidolonContext(sheet.eidolon, sheet.eidolon.master ? t.sheets.find(sheet.eidolon.master) : undefined, sys, lib)
      const texts = ctx ? eidolonProblems(sheet.eidolon, ctx) : ['Its Summoner, or the rules for its class, are not there, so its numbers stand still.']
      out.push({ sheet, findings: texts.map((text) => ({ level: 'wrong' as const, text })) })
      continue
    }
    out.push({ sheet, findings: checkSheet(sheet, sys, lib) })
  }
  return out
}

/** The report for several sheets. */
export function describeChecked(list: CheckedSheet[]): string {
  if (!list.length) return 'No sheets to check.'
  return list.map((c) => describeFindings(c.sheet.name, c.findings)).join('\n\n')
}

/**
 * What the AI player hasn't been told yet: findings not reported before. A finding that went away
 * (fixed) is forgotten, so it is reported again if it comes back.
 */
export function newFindings(list: CheckedSheet[], reported: Set<string>): CheckedSheet[] {
  const now = new Set<string>()
  const fresh: CheckedSheet[] = []
  for (const c of list) {
    const add = c.findings.filter((f) => {
      const k = findingKey(c.sheet.id, f)
      now.add(k)
      return !reported.has(k)
    })
    if (add.length) fresh.push({ sheet: c.sheet, findings: add })
  }
  for (const k of [...reported]) if (!now.has(k)) reported.delete(k)
  for (const k of now) reported.add(k)
  return fresh
}

/** The 2024 rule: one spell with a spell slot per turn. Remembers the last slot cast of each sheet in combat. */
export class SlotTurns {
  private last = new Map<string, { turn: string; spell: string }>()

  /** Note a slot spent now; returns a warning when the same character already spent one this turn. */
  spend(t: Table, sheetId: string, who: string, spell: string): string | null {
    const c = t.combat.current
    if (!c?.active || houseRule(t, 'twoSpells')) return null
    const turn = `${c.round}:${c.turn}`
    const before = this.last.get(sheetId)
    this.last.set(sheetId, { turn, spell })
    if (before?.turn !== turn) return null
    return (
      `Careful: ${who} already cast ${before.spell} with a spell slot this turn. The rules allow only one spell with a spell slot per turn ` +
      '(a cantrip is still fine). If that was a mistake, undo it with edit_sheet (resource +1) and say so, or ask the GM.'
    )
  }
}

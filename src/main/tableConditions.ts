import type { Token } from '../shared/scene'
import { isShown, type Sheet } from '../shared/sheet'
import type { StepOutcome } from './stage'
import type { Table } from './table'

// Adding and removing conditions on a token or its sheet, as one stage step. Used by the
// condition step and by statuses (Hold Person paralyses, a save frees).

/** Does the player see a change to this sheet? (A shown sheet, or a visible token linked to it.) */
export function sheetVisible(table: Table, sheet: Sheet, token?: Token): boolean {
  if (token && table.canSee(token)) return true
  return isShown(sheet)
}

const has = (list: string[], c: string): boolean => list.some((x) => x.toLowerCase() === c.toLowerCase())

/**
 * Add and remove conditions. With a sheet the sheet changes (and its linked token shows it);
 * otherwise the token. Returns the step outcome plus what really changed.
 */
export async function conditionOutcome(
  table: Table,
  target: { token?: Token; sheet?: Sheet },
  add0: string[],
  rm0: string[]
): Promise<StepOutcome<string> & { added: string[]; removed: string[]; now: string[] }> {
  const { token, sheet } = target
  const before = sheet ? sheet.conditions : (token?.conditions ?? [])
  const add = [...new Set(add0)].filter((c) => !has(before, c))
  const rm = rm0.filter((c) => has(before, c))
  const lower = rm.map((c) => c.toLowerCase())
  const change = (list: string[]): string[] => [...list.filter((c) => !lower.includes(c.toLowerCase())), ...add]
  let now: string[]
  let tok = token
  if (sheet) {
    const ch = await table.sheets.update(sheet.id, (s) => ({ ...s, conditions: change(s.conditions) }))
    now = ch.after.conditions
  } else if (token) {
    tok = await table.scenes.updateToken(token.id, (t) => ({ ...t, conditions: change(t.conditions) }))
    now = tok.conditions
  } else now = []
  const name = token?.name ?? sheet?.name ?? 'Someone'
  const bits: string[] = []
  if (add.length) bits.push(`is now ${add.join(', ')}`)
  if (rm.length) bits.push(`is no longer ${rm.join(', ')}`)
  const text = bits.length ? `${name} ${bits.join(' and ')}.` : `${name}'s conditions are unchanged.`
  const extra = { added: add, removed: rm, now }
  const seen = sheet ? sheetVisible(table, sheet, token) : !!tok && table.canSee(tok)
  if (!bits.length || !seen) return { result: text, secret: true, ...extra }
  if (tok && table.canSee(tok)) {
    return { result: text, log: { kind: 'condition', text }, cue: { kind: 'condition', tokenId: tok.id, added: add, removed: rm }, ...extra }
  }
  return { result: text, log: { kind: 'condition', text }, cue: { kind: 'sheet', sheetId: sheet!.id, keys: ['conditions'], text }, ...extra }
}

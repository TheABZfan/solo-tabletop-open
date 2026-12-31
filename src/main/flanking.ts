import { BREAKS_CONCENTRATION } from '../shared/statuses'
import { footprint, sizeSquares, type TokenSize } from '../shared/geometry'
import { floorOf } from '../shared/floors'
import { parseCell } from '../shared/grid'
import type { Token } from '../shared/scene'
import { sideOfFacts } from '../shared/spriteRules'
import { isRanged, withMode } from '../shared/sheetRolls'
import { hasTrait, traitNumber } from '../shared/weaponTraits'
import { deniesAdvantage, seesAllAround } from './attackSkills'
import { knows } from './coverSkills'
import { houseRule } from './houseRules'
import { feetBetween, sightLine, tokenSpot } from './tableCover'
import type { Table } from './table'

// The flanking house rule: two allies on exactly opposite sides or corners of an enemy's space.

const box = (tok: Token): { x0: number; y0: number; x1: number; y1: number } => {
  const c = parseCell(tok.cell)
  const n = sizeSquares(tok.size as TokenSize)
  return { x0: c.col, y0: c.row, x1: c.col + n, y1: c.row + n }
}

function nextTo(a: Token, b: Token): boolean {
  if (floorOf(a) !== floorOf(b) || Math.abs((a.elevation ?? 0) - (b.elevation ?? 0)) > 5) return false
  return footprint(parseCell(a.cell), a.size as TokenSize).some((p) => footprint(parseCell(b.cell), b.size as TokenSize).some((q) => Math.max(Math.abs(p.col - q.col), Math.abs(p.row - q.row)) === 1))
}

/** Does the line between the two centres go in and out through opposite sides (or corners) of the middle one's space? */
export function opposite(a: Token, b: Token, middle: Token): boolean {
  const m = box(middle)
  const mid = (t: Token): { x: number; y: number } => {
    const q = box(t)
    return { x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }
  }
  const p = mid(a)
  const q = mid(b)
  const dx = q.x - p.x
  const dy = q.y - p.y
  const E = 1e-9
  // Where along the line it crosses each edge, and whether it does so on the box.
  const crosses = (along: number, d: number, edge: number, other: number, od: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) < E) return false
    const k = (edge - along) / d
    const at = other + od * k
    return k >= -E && k <= 1 + E && at >= lo - E && at <= hi + E
  }
  return (
    (crosses(p.x, dx, m.x0, p.y, dy, m.y0, m.y1) && crosses(p.x, dx, m.x1, p.y, dy, m.y0, m.y1)) ||
    (crosses(p.y, dy, m.y0, p.x, dx, m.x0, m.x1) && crosses(p.y, dy, m.y1, p.x, dx, m.x0, m.x1))
  )
}

const OUT = [...BREAKS_CONCENTRATION, 'dead']

/** Can it threaten anybody: up, and not Incapacitated. */
function able(t: Table, tok: Token): boolean {
  const sheet = tok.sheet ? t.sheets.find(tok.sheet) : undefined
  const hp = sheet?.hp ?? tok.hp
  if (hp && hp.max > 0 && hp.current <= 0) return false
  return ![...tok.conditions, ...(sheet?.conditions ?? [])].some((c) => OUT.includes(c.toLowerCase()))
}

type Side = 'us' | 'them'
function sideOf(t: Table, tok: Token): Side | null {
  const s = sideOfFacts(t.spriteFacts(tok.id))
  return s === 'party' || s === 'ally' ? 'us' : s === 'enemy' ? 'them' : null
}

/** 2e: how far it strikes in melee, by the longest reach on its sheet. */
const reachOf = (t: Table, tok: Token): number =>
  t.family() !== 'pf2e' ? 5 : Math.max(5, ...(t.linkedSheet(tok)?.actions ?? []).filter((a) => a.attack !== undefined && !isRanged(a)).map((a) => (hasTrait(a, 'reach') ? (traitNumber(a, 'reach') ?? 10) : 5)))

const threatens = (t: Table, a: Token, target: Token, reach: number): boolean => nextTo(a, target) || (reach > 5 && floorOf(a) === floorOf(target) && feetBetween(t, a, target) <= reach)

const GANG_UP = /^gang up\b/i

/** Who stands opposite `a` across `target`, by position alone. `beside`: anywhere in reach will do (Gang Up). */
function across(t: Table, a: Token, target: Token, reach = 5, beside = false): Token[] {
  const side = sideOf(t, a)
  if (!side || !able(t, a) || !threatens(t, a, target, reach)) return []
  return (t.scene?.tokens ?? []).filter(
    (b) =>
      b.id !== a.id &&
      b.id !== target.id &&
      sideOf(t, b) === side &&
      able(t, b) &&
      threatens(t, b, target, reachOf(t, b)) &&
      (beside || (t.family() === 'pf2e' && !!knows(t.linkedSheet(b), GANG_UP)) || opposite(a, b, target)) &&
      // A wall between them and it: no threat.
      sightLine(t, tokenSpot(b), tokenSpot(target)).cover !== 'total'
  )
}

const flanked = (t: Table, tok: Token): boolean => {
  const side = sideOf(t, tok)
  if (!side) return false
  return (t.scene?.tokens ?? []).some((e) => {
    const s = sideOf(t, e)
    return s !== null && s !== side && across(t, e, tok).length > 0
  })
}

/** The ally that flanks `target` together with `attacker` (by the 5e house rule a flanked creature can't flank), or null. `reach`: of the attacker's weapon, in 2e. */
export function flankingWith(t: Table, attacker: Token, target: Token, reach = 5): Token | null {
  const side = sideOf(t, attacker)
  if (!side || sideOf(t, target) === side) return null
  if (t.family() === 'pf2e') {
    if (seesAllAround(t, target) || deniesAdvantage(t, attacker, target)) return null
    return across(t, attacker, target, reach, !!knows(t.linkedSheet(attacker), GANG_UP))[0] ?? null
  }
  const with_ = across(t, attacker, target)
  if (!with_.length || flanked(t, attacker)) return null
  return with_.find((b) => !flanked(t, b)) ?? null
}

/** A melee attack roll with flanking worked in, when the house rule is on and it applies. */
export function withFlanking(t: Table, formula: string, attacker: Token | null | undefined, target: Token | null | undefined, cancelled = false): { formula: string; note: string } {
  const none = { formula, note: '' }
  const rule = houseRule(t, 'flanking')
  if (!rule || !attacker || !target || !/^1?d20\b|^2d20k[hl]1\b/i.test(formula.replace(/\s+/g, ''))) return none
  const ally = flankingWith(t, attacker, target)
  if (!ally) return none
  // Never name an ally the player can't see.
  const who = t.canSee(ally) ? ` with ${ally.name}` : ''
  if (rule === 'plus2') return { formula: `${formula}+2`, note: `flanking${who} +2` }
  // Advantage and disadvantage have cancelled out already: more advantage changes nothing.
  if (cancelled) return none
  // Advantage cancels a disadvantage, and two advantages are still one.
  const f = formula.replace(/\s+/g, '')
  if (/^2d20kh1/i.test(f)) return none
  if (/^2d20kl1/i.test(f)) return { formula: f.replace(/^2d20kl1/i, '1d20'), note: `flanking${who} cancels the disadvantage` }
  return { formula: withMode(f, 'advantage'), note: `flanking${who}, with advantage` }
}

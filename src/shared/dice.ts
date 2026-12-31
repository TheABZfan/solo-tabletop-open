import type { DieKind } from './polyhedra'

/**
 * Dice notation: d20, 2d6+3, 4d6dl1, 2d20kh1, 2d20kl1, d%, 1d8+1d6+2, and 2d6min3 (no die counts as less than 3).
 * Parsing and scoring are pure; the physics decides each die's face.
 */
export class DiceError extends Error {}

export type KeepRule = { kind: 'kh' | 'kl' | 'dh' | 'dl'; n: number }

export interface DiceTerm {
  type: 'dice'
  sign: 1 | -1
  count: number
  /** 4..20, or 100 for d% / d100. */
  sides: number
  keep?: KeepRule
  /** Great Weapon Fighting, Elemental Adept: a die that shows less counts as this. */
  min?: number
}
export interface ConstTerm {
  type: 'const'
  sign: 1 | -1
  value: number
}
export type Term = DiceTerm | ConstTerm

export interface ParsedFormula {
  /** Normalised text, e.g. "2d20kh1+5". */
  text: string
  terms: Term[]
}

/** One physical die to throw. A d% is two d10s: tens and units. */
export interface PhysicalDie {
  kind: DieKind
  /** "tens" marks the percentile tens die (shows 00..90). */
  variant?: 'tens'
}

export const MAX_DICE = 60
const PHYSICAL = new Set([4, 6, 8, 10, 12, 20, 100])

export function parseFormula(input: string): ParsedFormula {
  const s = input.replace(/\s+/g, '').toLowerCase()
  if (!s) throw new DiceError('The formula is empty. Try something like "d20+5" or "2d6".')
  const terms: Term[] = []
  const re = /([+-]?)(?:(\d*)d(\d+|%)((?:kh|kl|dh|dl|k)\d*)?(?:min(\d+))?|(\d+))/y
  let pos = 0
  let total = 0
  while (pos < s.length) {
    re.lastIndex = pos
    const m = re.exec(s)
    if (!m || m.index !== pos || m[0] === '' || (pos > 0 && !m[1])) {
      throw new DiceError(
        `I can't read "${input}" near "${s.slice(pos) || s}". Use dice like d20, 2d6+3, 4d6dl1, 2d20kh1 or d%.`
      )
    }
    const sign: 1 | -1 = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      terms.push({ type: 'const', sign, value: Number(m[6]) })
    } else {
      const count = m[2] === '' ? 1 : Number(m[2])
      const sides = m[3] === '%' ? 100 : Number(m[3])
      if (count < 1) throw new DiceError(`"${m[0]}" rolls no dice.`)
      if (!PHYSICAL.has(sides)) {
        throw new DiceError(`There is no d${sides} in the tray. Use d4, d6, d8, d10, d12, d20 or d% (d100).`)
      }
      let keep: KeepRule | undefined
      if (m[4]) {
        const km = /^(kh|kl|dh|dl|k)(\d*)$/.exec(m[4])!
        const kind = (km[1] === 'k' ? 'kh' : km[1]) as KeepRule['kind']
        const n = km[2] === '' ? 1 : Number(km[2])
        const limit = kind.startsWith('k') ? count : count - 1
        if (n < (kind.startsWith('k') ? 1 : 0) || n > limit) {
          throw new DiceError(`"${m[0]}": can't ${kind.startsWith('k') ? 'keep' : 'drop'} ${n} of ${count} dice.`)
        }
        keep = { kind, n }
      }
      const min = m[5] === undefined ? undefined : Number(m[5])
      if (min !== undefined && (min < 1 || min > sides)) throw new DiceError(`"${m[0]}": a d${sides} can't count as at least ${min}.`)
      total += count * (sides === 100 ? 2 : 1)
      terms.push({ type: 'dice', sign, count, sides, keep, ...(min ? { min } : {}) })
    }
    pos = re.lastIndex
  }
  if (total > MAX_DICE) throw new DiceError(`That's ${total} dice; the tray holds at most ${MAX_DICE}.`)
  if (!terms.some((t) => t.type === 'dice')) throw new DiceError(`"${input}" has no dice in it.`)
  return { text: formatTerms(terms), terms }
}

function termText(t: Term): string {
  if (t.type === 'const') return String(t.value)
  const sides = t.sides === 100 ? '%' : String(t.sides)
  return `${t.count}d${sides}${t.keep ? t.keep.kind + t.keep.n : ''}${t.min ? `min${t.min}` : ''}`
}

function formatTerms(terms: Term[]): string {
  return terms.map((t, i) => (i === 0 ? (t.sign < 0 ? '-' : '') : t.sign < 0 ? '-' : '+') + termText(t)).join('')
}

/** The physical dice a formula needs, in order. */
export function physicalDice(f: ParsedFormula): PhysicalDie[] {
  const out: PhysicalDie[] = []
  for (const t of f.terms) {
    if (t.type !== 'dice') continue
    for (let i = 0; i < t.count; i++) {
      if (t.sides === 100) out.push({ kind: 'd10', variant: 'tens' }, { kind: 'd10' })
      else out.push({ kind: `d${t.sides}` as DieKind })
    }
  }
  return out
}

export interface RolledDie {
  sides: number
  value: number
  kept: boolean
  /** What the die really shows, when it counts as more. */
  face?: number
  /** For d%: the two d10 faces, tens first. */
  parts?: [number, number]
}

export interface RolledTerm {
  text: string
  sign: 1 | -1
  dice: RolledDie[]
  value: number
}

export interface RollOutcome {
  formula: string
  terms: RolledTerm[]
  total: number
  /** e.g. "2d20kh1 [17, (4)] + 5 = 22" */
  breakdown: string
}

/** Percentile from two d10 faces (1..10 each): tens shows 00..90, units 0..9, 00+0 = 100. */
export function percentile(tensFace: number, unitsFace: number): number {
  const v = (tensFace % 10) * 10 + (unitsFace % 10)
  return v === 0 ? 100 : v
}

/** Score a formula given each physical die's face, in the order of physicalDice(). */
export function scoreFormula(f: ParsedFormula, faces: number[]): RollOutcome {
  let k = 0
  const terms: RolledTerm[] = []
  for (const t of f.terms) {
    if (t.type === 'const') {
      terms.push({ text: String(t.value), sign: t.sign, dice: [], value: t.value })
      continue
    }
    const dice: RolledDie[] = []
    for (let i = 0; i < t.count; i++) {
      if (t.sides === 100) {
        const a = faces[k++]
        const b = faces[k++]
        dice.push({ sides: 100, value: percentile(a, b), kept: true, parts: [a, b] })
      } else {
        const face = faces[k++]
        dice.push(t.min && face < t.min ? { sides: t.sides, value: t.min, kept: true, face } : { sides: t.sides, value: face, kept: true })
      }
    }
    if (dice.some((d) => d.value === undefined || Number.isNaN(d.value))) throw new DiceError('Missing die results.')
    if (t.keep) {
      const order = dice.map((d, i) => ({ v: d.value, i })).sort((a, b) => a.v - b.v || a.i - b.i)
      const { kind, n } = t.keep
      let keepIdx: number[]
      if (kind === 'kh') keepIdx = order.slice(order.length - n).map((o) => o.i)
      else if (kind === 'kl') keepIdx = order.slice(0, n).map((o) => o.i)
      else if (kind === 'dh') keepIdx = order.slice(0, order.length - n).map((o) => o.i)
      else keepIdx = order.slice(n).map((o) => o.i)
      dice.forEach((d, i) => (d.kept = keepIdx.includes(i)))
    }
    const value = dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0)
    terms.push({ text: termText(t), sign: t.sign, dice, value })
  }
  const total = terms.reduce((s, t) => s + t.sign * t.value, 0)
  const parts = terms.map((t, i) => {
    const op = i === 0 ? (t.sign < 0 ? '-' : '') : t.sign < 0 ? ' - ' : ' + '
    const body = t.dice.length
      ? `${t.text} [${t.dice.map((d) => {
          const v = d.face === undefined ? String(d.value) : `${d.face}→${d.value}`
          return d.kept ? v : `(${v})`
        }).join(', ')}]`
      : t.text
    return op + body
  })
  return { formula: f.text, terms, total, breakdown: `${parts.join('')} = ${total}` }
}

/** Turn a d20 roll into advantage/disadvantage: the first plain 1d20 becomes 2d20kh1 / 2d20kl1. */
export function applyAdvantage(formula: string, mode: 'none' | 'advantage' | 'disadvantage'): string {
  if (mode === 'none') return formula
  const f = parseFormula(formula)
  const t = f.terms.find((x): x is DiceTerm => x.type === 'dice' && x.sides === 20 && x.count === 1 && !x.keep)
  if (!t) return f.text
  t.count = 2
  t.keep = { kind: mode === 'advantage' ? 'kh' : 'kl', n: 1 }
  return formatTerms(f.terms)
}

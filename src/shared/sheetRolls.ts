/** Rolls that come from a sheet: checks, saves, attacks, damage, spells, hit dice. */
import { applyAdvantage, parseFormula } from './dice'
import { diceFrom, evalFormula, findIn, layoutOf, makeCalc, signed, type Action, type LayoutItem, type Sheet, type SheetRoll, type SystemSheet } from './sheet'
import { SheetError } from './sheetOps'

export interface RollSpec {
  formula: string
  /** e.g. "Stealth", "Longbow attack". */
  label: string
  /** Resource spent by this roll (ammunition). */
  ammo?: string
}

type Part = 'main' | 'sub' | 'third'

function layoutItems(sheet: Sheet, sys: SystemSheet): LayoutItem[] {
  const want = layoutOf(sheet, sys)
  const lays = [sys.layouts[want], ...Object.values(sys.layouts).filter((l) => l !== sys.layouts[want])]
  const out: LayoutItem[] = []
  const seen = new Set<string>()
  for (const l of lays) {
    for (const it of [...l.header, ...l.tabs.flatMap((t) => t.sections.flatMap((s) => s.items ?? []))]) {
      if (seen.has(it.key)) continue
      seen.add(it.key)
      out.push(it)
    }
  }
  return out
}

function itemRoll(it: LayoutItem, part: Part, sys: SystemSheet): { template: string; label: string } | null {
  const base = it.label ?? sys.fields[it.key]?.label ?? sys.computed[it.key]?.label ?? it.key
  if (part === 'main' && it.roll) return { template: it.roll, label: base }
  if (part === 'sub' && it.subRoll) return { template: it.subRoll, label: `${base}${it.subLabel && it.subLabel !== 'Check' ? ` ${it.subLabel.toLowerCase()}` : ' check'}` }
  if (part === 'third' && it.thirdRoll) return { template: it.thirdRoll, label: `${base} ${(it.thirdLabel ?? 'save').toLowerCase()}` }
  return null
}

/** How a critical hit's damage is worked out. */
export interface CritStyle {
  /** House rule "Deadly criticals": the ordinary dice count as their highest faces and the critical dice are rolled on top. */
  deadly?: boolean
  /** 2e: the whole damage doubles, the flat bonus too. */
  doubleAll?: boolean
}

/**
 * The damage of a critical hit. The book in 5e: twice the dice ("1d8+3" → "2d8+3"); in 2e: twice everything
 * ("1d8+4" → "2d8+8"). With deadly criticals: "8+1d8+3", in 2e "8+1d8+8".
 */
export function critDice(formula: string, how: CritStyle = {}): string {
  if (how.deadly || how.doubleAll) {
    try {
      const terms = parseFormula(formula).terms
      let full = 0
      let out = ''
      for (const t of terms) {
        const sign = t.sign < 0 ? '-' : '+'
        if (t.type === 'const') {
          out += `${sign}${t.value * (how.doubleAll ? 2 : 1)}`
          continue
        }
        const sides = t.sides === 100 ? '%' : t.sides
        const min = t.min ? `min${t.min}` : ''
        if (t.keep) {
          // "Keep the best" can't simply be twice the dice: the same throw is added once more.
          const one = `${sign}${t.count}d${sides}${t.keep.kind}${t.keep.n}${min}`
          const kept = t.keep.kind.startsWith('k') ? t.keep.n : t.count - t.keep.n
          if (how.deadly && t.sign > 0) full += kept * t.sides
          out += how.deadly && t.sign > 0 ? one : `${one}${one}`
        } else if (how.deadly && t.sign > 0) {
          full += t.count * t.sides
          out += `+${t.count}d${sides}${min}`
        } else out += `${sign}${t.count * 2}d${sides}${min}`
      }
      return `${full || ''}${out}`.replace(/^\+/, '')
    } catch {
      // Not dice the app can read: the plain doubling below.
    }
  }
  return formula.replace(/(^|[+\-\s])(\d*)d(\d+)/gi, (_m, pre: string, n: string, sides: string) => `${pre}${(Number(n || 1) * 2).toString()}d${sides}`)
}

/** Is this a shot or a throw from afar (so nobody flanks with it)? */
export function isRanged(a: Pick<Action, 'kind' | 'ammo' | 'range'> | undefined): boolean {
  if (!a) return false
  const kind = (a.kind ?? '').toLowerCase()
  if (kind === 'melee') return false
  return kind === 'ranged' || !!a.ammo || (/\d{2,}/.test(a.range ?? '') && !/reach/i.test(a.range ?? ''))
}

export function rollSpec(sheet: Sheet, sys: SystemSheet, what: SheetRoll, opts: { crit?: CritStyle | null } = {}): RollSpec {
  const calc = makeCalc(sheet, sys)
  switch (what.kind) {
    case 'item': {
      const it = layoutItems(sheet, sys).find((x) => x.key === what.key)
      const r = it ? itemRoll(it, what.part ?? 'main', sys) : null
      if (!r) throw new SheetError(`There is nothing to roll for "${what.key}".`)
      return { formula: diceFrom(r.template, calc), label: r.label }
    }
    case 'attack': {
      const a = findIn(sheet.actions, what.id)
      if (!a) throw new SheetError(`${sheet.name} has no attack "${what.id}".`)
      if (a.attack === undefined || a.attack === '') throw new SheetError(`${a.name} has no attack roll. Roll its damage instead.`)
      const bonus = evalFormula(a.attack, calc)
      return { formula: `1d20${bonus ? signed(bonus) : ''}`, label: `${a.name} attack`, ammo: a.ammo }
    }
    case 'damage': {
      const a = findIn(sheet.actions, what.id)
      if (!a) throw new SheetError(`${sheet.name} has no attack "${what.id}".`)
      if (!a.damage) throw new SheetError(`${a.name} has no damage dice on the sheet.`)
      const f = diceFrom(a.damage, calc)
      return { formula: opts.crit ? critDice(f, opts.crit) : f, label: `${a.name} damage${a.damageType ? ` (${a.damageType})` : ''}${opts.crit ? ', critical' : ''}` }
    }
    case 'spellAttack': {
      const sp = findIn(sheet.spells, what.id)
      if (!sp) throw new SheetError(`${sheet.name} has no spell "${what.id}".`)
      const bonus = sys.spellAttack ? calc.num(sys.spellAttack) : 0
      return { formula: `1d20${bonus ? signed(bonus) : ''}`, label: `${sp.name} spell attack` }
    }
    case 'spellDamage': {
      const sp = findIn(sheet.spells, what.id)
      if (!sp) throw new SheetError(`${sheet.name} has no spell "${what.id}".`)
      if (!sp.damage) throw new SheetError(`${sp.name} has no damage dice on the sheet.`)
      const f = diceFrom(sp.damage, calc)
      return { formula: opts.crit ? critDice(f, opts.crit) : f, label: `${sp.name}${opts.crit ? ' (critical)' : ''}` }
    }
    case 'concentration': {
      if (!sys.concentration) throw new SheetError('This game system has no concentration save.')
      return { formula: diceFrom(sys.concentration.roll, calc), label: `Concentration (${sys.concentration.label})` }
    }
    case 'hitDie': {
      const r = findIn(sheet.resources, what.id)
      if (!r || r.kind !== 'hitdie' || !r.die) throw new SheetError('That is not a hit die resource.')
      const bonus = evalFormula(sys.hitDieBonus, calc)
      return { formula: `1${r.die}${bonus ? signed(bonus) : ''}`, label: `Hit die (${r.die})` }
    }
  }
}

/** Roll with advantage or disadvantage (only d20 rolls change). */
export function withMode(formula: string, mode: 'normal' | 'advantage' | 'disadvantage' | undefined): string {
  if (!mode || mode === 'normal') return formula
  try {
    return applyAdvantage(formula, mode)
  } catch {
    return formula
  }
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Find a roll on a sheet by its name, for the GM: "Stealth", "Dex save", "Wisdom check",
 * "Longbow" (attack), "Longbow damage", "Fire Bolt" (spell attack), "Initiative", "Concentration".
 */
export function findNamedRoll(sheet: Sheet, sys: SystemSheet, name: string): SheetRoll {
  const q = norm(name)
  const entries: { names: string[]; what: SheetRoll }[] = []
  for (const it of layoutItems(sheet, sys)) {
    const label = norm(it.label ?? sys.fields[it.key]?.label ?? sys.computed[it.key]?.label ?? it.key)
    const short = it.short ? norm(it.short) : null
    if (it.roll) entries.push({ names: [label, it.key], what: { kind: 'item', key: it.key, part: 'main' } })
    if (it.subRoll) {
      const n = [label, `${label} check`, it.key, ...(short ? [short, `${short} check`] : [])]
      entries.push({ names: n, what: { kind: 'item', key: it.key, part: 'sub' } })
    }
    if (it.thirdRoll) {
      const word = norm(it.thirdLabel ?? 'save')
      const n = [`${label} ${word}`, `${label} saving throw`, ...(short ? [`${short} ${word}`, `${short} saving throw`] : [])]
      entries.push({ names: n, what: { kind: 'item', key: it.key, part: 'third' } })
    }
  }
  for (const a of sheet.actions) {
    const n = norm(a.name)
    if (a.attack !== undefined && a.attack !== '') entries.push({ names: [n, `${n} attack`, a.id], what: { kind: 'attack', id: a.id } })
    if (a.damage) entries.push({ names: [`${n} damage`, ...(a.attack === undefined || a.attack === '' ? [n] : [])], what: { kind: 'damage', id: a.id } })
  }
  for (const sp of sheet.spells) {
    const n = norm(sp.name)
    if (sp.attack) entries.push({ names: [n, `${n} attack`], what: { kind: 'spellAttack', id: sp.id } })
    if (sp.damage) entries.push({ names: [`${n} damage`, ...(sp.attack ? [] : [n])], what: { kind: 'spellDamage', id: sp.id } })
  }
  if (sys.concentration) entries.push({ names: ['concentration', 'concentration save'], what: { kind: 'concentration' } })
  for (const r of sheet.resources) if (r.kind === 'hitdie') entries.push({ names: ['hit die', `hit die ${r.die ?? ''}`.trim(), norm(r.name)], what: { kind: 'hitDie', id: r.id } })
  const hit = entries.find((e) => e.names.includes(q))
  if (hit) return hit.what
  const loose = entries.find((e) => e.names.some((n) => n.startsWith(q)))
  if (loose) return loose.what
  const some = [...new Set(entries.map((e) => e.names[0]))].slice(0, 30).join(', ')
  throw new SheetError(`${sheet.name}'s sheet has no roll called "${name}". Some it has: ${some}.`)
}

/** Every d20 check on a sheet by its label ("Athletics", "Dexterity save"), for the "suggest another skill" list. */
export function checkNames(sheet: Sheet, sys: SystemSheet): string[] {
  const out = new Set<string>()
  for (const it of layoutItems(sheet, sys))
    for (const part of ['main', 'sub', 'third'] as const) {
      const r = itemRoll(it, part, sys)
      if (r && /^1?d20\b/i.test(r.template)) out.add(r.label)
    }
  return [...out]
}

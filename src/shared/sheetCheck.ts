/**
 * The sheet check: a character sheet held up against the rules the app knows (the class files, the
 * system's formulas, 5e's level-wide scaling) and against itself (numbers typed into text that no
 * longer match). It never changes the sheet: it says what looks wrong and how to put it right.
 * No Node, no DOM: the GM's and the AI player's tools and the Step relay all use it.
 */
import { ABILITIES, ABILITY_NAMES, castingOf, columnAt, columnNumber, guessClasses, slotsFor, type ClassAtLevel, type ClassFile } from './classes'
import { cantripDice, leadingDice, scalesByDice, usesFollowProficiency } from './dndScaling'
import { resetFor, resourceMax, type ClassLibrary } from './levelUp'
import { makeCalc, type Sheet, type SheetClass, type SystemSheet } from './sheet'

/** wrong: against the rules or the sheet's own numbers. check: probably wrong, a person should look. tidy: missing detail. */
export type FindingLevel = 'wrong' | 'check' | 'tidy'

export interface SheetFinding {
  level: FindingLevel
  /** What is wrong, in plain words. */
  text: string
  /** How to put it right. */
  fix?: string
  /** Only the GM can fix it (the player's tools can't reach it). */
  gm?: boolean
}

const RESET_WORDS: Record<string, string> = { short: 'a Short or Long Rest', long: 'a Long Rest', dawn: 'dawn', turn: 'the start of each turn', combat: 'the start of each combat', refocus: 'Refocus', none: 'never' }
const base = (name: string): string => name.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase()
/** Features that are only a heading in the class table or recur at many levels. */
const GENERIC_FEATURE = /^(ability score improvement|epic boon|subclass feature|.* subclass|spellcasting|pact magic|extra attack)$/i

/** Everything the check finds on one sheet, worst first. `lib` is the class library (5e), or null. */
export function checkSheet(s: Sheet, sys: SystemSheet, lib: ClassLibrary | null): SheetFinding[] {
  const out: SheetFinding[] = []
  const calc = makeCalc(s, sys)
  const dnd = sys.family === 'dnd5e'
  for (const p of calc.problems) out.push({ level: 'wrong', text: `A worked-out number can't be calculated: ${p}`, gm: true })

  if (dnd && lib && s.kind !== 'npc') checkClasses(s, sys, lib, out)
  if (dnd) checkScaling(s, sys, out)
  checkText(s, sys, out)
  checkOverrides(s, sys, out)
  checkBare(s, out)

  const order: Record<FindingLevel, number> = { wrong: 0, check: 1, tidy: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level])
}

// ---------------------------------------------------------------- classes, levels, counters, slots, features

function checkClasses(s: Sheet, sys: SystemSheet, lib: ClassLibrary, out: SheetFinding[]): void {
  const calc = makeCalc(s, sys)
  let classes: SheetClass[] = s.classes ?? []
  if (!classes.length) {
    classes = guessClasses(s, lib.all)
    out.push({
      level: 'wrong',
      text: `The sheet has no class entry${classes.length ? ` (it reads as ${classes.map((c) => `${c.name} ${c.level}`).join(' / ')} from the subtitle)` : ''}, so the level-up wizard and this check can only guess.`,
      fix: 'The GM sets "classes" on the sheet (class id, name, level, subclass) with update_sheet.',
      gm: true
    })
    if (!classes.length) return
  }
  const total = classes.reduce((n, c) => n + c.level, 0)
  const level = calc.num('level')
  if (sys.fields.level && level !== total) out.push({ level: 'wrong', text: `Level is ${level} but the classes add up to ${total}.`, gm: true })

  const ats: ClassAtLevel[] = []
  for (const c of classes) {
    const cls = lib.get(c.id) ?? lib.find(c.name, 'class')
    if (!cls) {
      out.push({ level: 'tidy', text: `There is no class file for ${c.name}, so its features and counters can't be checked.` })
      continue
    }
    const sub = c.subclass ? (lib.get(c.subclass) ?? lib.find(c.subclassName ?? c.subclass, 'subclass')) : undefined
    if (cls.subclassLevel && c.level >= cls.subclassLevel && !c.subclass) out.push({ level: 'check', text: `${cls.name} ${c.level} should have a subclass by now (chosen at level ${cls.subclassLevel}), and the sheet's classes don't name one.`, gm: true })
    ats.push({ cls, sub, level: c.level })
  }
  if (!ats.length) return
  const keep = new Set((s.tweaks?.keep ?? []).map((k) => k.toLowerCase()))

  // Saving throws: the first class's.
  const first = ats[0].cls
  for (const a of first.saves ?? []) {
    if (!calc.num(`${a}_save_prof`)) out.push({ level: 'wrong', text: `${first.name}s are proficient in ${ABILITY_NAMES[a]} saving throws, and the sheet isn't.`, fix: `Set values.${a}_save_prof to 1.` })
  }

  // Ability scores.
  const cap = s.tweaks?.abilityMax ?? 20
  for (const a of ABILITIES) {
    const v = calc.num(a)
    if (v > cap) out.push({ level: 'check', text: `${ABILITY_NAMES[a]} is ${v}, above ${cap}. Only a magic item, an Epic Boon or a house rule allows that.` })
  }

  // Hit dice: one per class level, of the class's die.
  const dice = new Map<string, number>()
  for (const a of ats) if (a.cls.hitDie) dice.set(a.cls.hitDie, (dice.get(a.cls.hitDie) ?? 0) + a.level)
  const hd = s.resources.filter((r) => r.kind === 'hitdie')
  for (const [die, n] of dice) {
    const r = hd.find((x) => x.die === die) ?? (hd.length === 1 && !hd[0].die ? hd[0] : undefined)
    if (!r) out.push({ level: 'wrong', text: `No ${die} hit dice on the sheet; there should be ${n}.` })
    else if (r.max !== n && !keep.has('hit dice')) out.push({ level: 'wrong', text: `${r.name}: ${r.max}, but the classes give ${n} ${die}.`, fix: `Set its max to ${n}.` })
  }

  // Hit points: never more than every die rolled at its best (plus 2 a level for Tough-like extras).
  if (dice.size) {
    const con = calc.num('con_mod')
    const dieMax = (d: string): number => Number(d.slice(1))
    let best = 0
    for (const a of ats) best += a.level * (dieMax(a.cls.hitDie ?? 'd8') + con)
    best += total * (2 + (s.tweaks?.hpPerLevel ?? 0))
    if (s.hp.max > best) out.push({ level: 'check', text: `Max HP ${s.hp.max} is more than this character could have even with every hit die at its highest (${best}).` })
  }

  // Counters from the class files: present, the right maximum, the right reset.
  for (const a of ats) {
    for (const file of [a.cls, a.sub].filter((x): x is ClassFile => !!x)) {
      for (const r of file.resources ?? []) {
        const max = resourceMax(r, file, a.level, s, sys)
        if (max <= 0 || keep.has(r.name.toLowerCase())) continue
        const ex = s.resources.find((x) => base(x.name) === base(r.name))
        if (!ex) {
          out.push({ level: 'wrong', text: `${r.name} is missing (${file.name} ${a.level} has ${max}).`, fix: `Add the counter ${r.name}: max ${max}, back on ${RESET_WORDS[resetFor(r, a.level)]}.` })
          continue
        }
        if (ex.max !== max && !ex.maxFrom) out.push({ level: 'wrong', text: `${ex.name} has ${ex.max} uses; ${file.name} ${a.level} gives ${max}.`, fix: `Set its max to ${max}.` })
        const reset = resetFor(r, a.level)
        if (ex.reset !== reset) out.push({ level: 'wrong', text: `${ex.name} comes back on ${RESET_WORDS[ex.reset]}; the rules say ${RESET_WORDS[reset]}.`, fix: `Set its reset to "${reset}".` })
        if (r.shortRegain && !ex.shortRegain) out.push({ level: 'wrong', text: `${ex.name} should get ${r.shortRegain === 'half' ? 'half (rounded up)' : r.shortRegain === 1 ? 'one use' : `${r.shortRegain} uses`} back on a Short Rest (all on a Long Rest), and the sheet doesn't say so.`, fix: `Set shortRegain ${r.shortRegain} on ${ex.name}; rests then do it by themselves.` })
      }
    }
  }

  // Spell slots.
  if (!keep.has('slots')) {
    const { slots, pact } = slotsFor(ats, s.tweaks)
    const have = s.resources.filter((r) => r.kind === 'slot')
    slots.forEach((n, i) => {
      const r = have.find((x) => x.level === i + 1)
      if (!r) out.push({ level: 'wrong', text: `No level ${i + 1} spell slots; the table gives ${n}.` })
      else if (r.max !== n) out.push({ level: 'wrong', text: `Level ${i + 1} spell slots: ${r.max}; the table gives ${n}.`, fix: `Set its max to ${n}.` })
    })
    for (const r of have) if ((r.level ?? 0) > slots.length) out.push({ level: 'wrong', text: `${r.name}: level ${r.level} slots, but the table gives nothing above level ${slots.length}.` })
    const pr = s.resources.find((r) => r.kind === 'pact')
    if (pact && pr && (pr.max !== pact.count || pr.level !== pact.level)) out.push({ level: 'wrong', text: `Pact slots ${pr.max} × level ${pr.level}; the table gives ${pact.count} × level ${pact.level}.` })
  }

  // Spells: cantrip and prepared counts, and nothing above the highest slot.
  const casting = ats.map((a) => ({ a, cast: castingOf(a, s.tweaks) })).filter((x) => x.cast)
  if (casting.length === 1) {
    const { a, cast } = casting[0]
    const owner = cast!.owner
    const cantripsAllowed = cast!.sc.cantrips ? columnNumber(columnAt(owner, cast!.sc.cantrips, a.level)) : 0
    const cantrips = s.spells.filter((x) => x.level === 0 && !x.uses)
    if (cantripsAllowed && cantrips.length < cantripsAllowed) out.push({ level: 'check', text: `${cantrips.length} cantrips; ${owner.name} ${a.level} knows ${cantripsAllowed}.` })
    const preparedAllowed = cast!.sc.prepared ? columnNumber(columnAt(owner, cast!.sc.prepared, a.level)) : 0
    const always = /always prepared|domain spell|circle spell|oath spell|psionic spell|patron spell|expanded spell|from a feat|magic initiate/i
    const prepared = s.spells.filter((x) => x.level > 0 && x.prepared && !x.uses && !always.test(x.notes ?? ''))
    if (preparedAllowed && prepared.length !== preparedAllowed)
      out.push({
        level: 'check',
        text: `${prepared.length} spells marked prepared; ${owner.name} ${a.level} prepares ${preparedAllowed}. Spells that are always prepared (domain, circle, subclass lists) or come from a feat don't count, so say so in their notes ("Always prepared", "Magic Initiate").`
      })
  }
  const { slots: allSlots, pact: allPact } = slotsFor(ats, s.tweaks)
  const top = Math.max(allSlots.length, allPact?.level ?? 0)
  for (const sp of s.spells) {
    if (sp.level > top && !sp.uses) out.push({ level: 'wrong', text: `${sp.name} is a level ${sp.level} spell, and the highest slot is level ${top}.`, fix: 'Remove it, or name the counter that lets the character cast it (uses).' })
  }

  // Features: every one the levels bring, and none from a higher level.
  const have = new Set(s.features.map((f) => base(f.name)))
  for (const a of ats) {
    for (const file of [a.cls, a.sub].filter((x): x is ClassFile => !!x)) {
      const earned = new Set<string>()
      for (const [lv, list] of Object.entries(file.levels)) if (Number(lv) <= a.level) for (const f of list) earned.add(base(f.name))
      const missing: string[] = []
      for (const [lv, list] of Object.entries(file.levels)) {
        const n = Number(lv)
        for (const f of list) {
          const k = base(f.name)
          if (f.marker || GENERIC_FEATURE.test(k)) continue
          if (n <= a.level && !have.has(k) && !hasLike(s, k)) missing.push(`${f.name} (${n})`)
          if (n > a.level && !earned.has(k) && (have.has(k) || hasLike(s, k)))
            out.push({ level: 'wrong', text: `${f.name} is a ${file.name} level ${n} feature; ${s.name} is ${a.cls.name} ${a.level}, so it can't be used yet.`, fix: `Remove it until level ${n}.` })
        }
      }
      if (missing.length) out.push({ level: 'check', text: `${file.name} features not on the sheet: ${missing.join(', ')}.`, fix: 'Add each with its rules text (or note on the sheet where it is kept under another name).' })
    }
  }
}

/** A feature named inside another one's name or text heading ("Wild Shape" inside "Wild Shape (Brown Bear)"). */
function hasLike(s: Sheet, k: string): boolean {
  return s.features.some((f) => f.name.toLowerCase().includes(k)) || s.resources.some((r) => base(r.name) === k) || s.actions.some((a) => base(a.name) === k)
}

// ---------------------------------------------------------------- what grows with the character

function checkScaling(s: Sheet, sys: SystemSheet, out: SheetFinding[]): void {
  const calc = makeCalc(s, sys)
  const level = calc.num('level')
  const want = cantripDice(level)
  const templ = sys.computed.cantrip_dice ? ' Write it as {cantrip_dice}d<die> and it follows the level from now on.' : ''
  const cantrips = new Set(s.spells.filter((x) => x.level === 0).map((x) => x.name.toLowerCase()))
  const check = (name: string, damage: string | undefined): void => {
    const n = leadingDice(damage)
    if (n === null || n === want || !scalesByDice(name)) return
    out.push({ level: 'wrong', text: `${name} does ${damage}; at character level ${level} a cantrip rolls ${want} dice.`, fix: `Damage ${damage!.replace(/^\s*\d+d/, `${want}d`)}.${templ}` })
  }
  for (const sp of s.spells) if (sp.level === 0) check(sp.name, sp.damage)
  for (const a of s.actions) if (cantrips.has(a.name.toLowerCase())) check(`${a.name} (attack)`, a.damage)

  const prof = calc.num('prof')
  for (const r of s.resources) {
    if (!usesFollowProficiency(r.name) || r.maxFrom) continue
    if (r.max !== prof) out.push({ level: 'wrong', text: `${r.name} has ${r.max} uses; it gets as many as the Proficiency Bonus (${prof}).`, fix: `Set maxFrom "prof" on ${r.name} so it follows the bonus from now on.` })
    else out.push({ level: 'tidy', text: `${r.name} is right now but typed in; it should follow the Proficiency Bonus.`, fix: `Set maxFrom "prof" on ${r.name}.` })
  }
}

// ---------------------------------------------------------------- numbers typed into text

function checkText(s: Sheet, sys: SystemSheet, out: SheetFinding[]): void {
  const calc = makeCalc(s, sys)
  const has = (k: string): boolean => !!(sys.computed[k] || sys.fields[k])
  const dc = has('spell_dc') ? calc.num('spell_dc') : null
  const atk = has('spell_attack') ? calc.num('spell_attack') : null
  const pp = has('passive_perception') ? calc.num('passive_perception') : null
  const stale: string[] = []
  const look = (where: string, text: string | undefined, spellish: boolean): void => {
    if (!text) return
    if (pp !== null) for (const m of text.matchAll(/passive (?:wisdom \()?perception\)?\s*:?\s*(\d{1,2})\b/gi)) if (Number(m[1]) !== pp) stale.push(`${where} says Passive Perception ${m[1]} (it is ${pp})`)
    if (!spellish) return
    if (dc !== null) for (const m of text.matchAll(/\bDC\s*(\d{1,2})\b/g)) if (Number(m[1]) !== dc) stale.push(`${where} says DC ${m[1]} (spell save DC is ${dc})`)
    if (atk !== null) for (const m of text.matchAll(/\bspell attack\s*(?:bonus\s*)?([+-]\d{1,2})\b/gi)) if (Number(m[1]) !== atk) stale.push(`${where} says spell attack ${m[1]} (it is ${atk >= 0 ? '+' : ''}${atk})`)
  }
  for (const sp of s.spells) look(sp.name, sp.notes, true)
  for (const a of s.actions) look(a.name, a.notes, a.kind === 'spell')
  for (const f of s.features) look(f.name, f.text, /spell|sorcer|innate|psionic|magic/i.test(`${f.name} ${f.source ?? ''}`) && !/\bDC\s*=|8\s*\+/i.test(f.text ?? ''))
  for (const r of s.resources) look(r.name, r.notes, false)
  for (const [k, def] of Object.entries(sys.fields)) if (def.type === 'text') look(def.label ?? k, typeof s.values[k] === 'string' ? (s.values[k] as string) : undefined, false)
  if (stale.length)
    out.push({
      level: 'wrong',
      text: `Numbers typed into text are out of date: ${stale.join('; ')}.`,
      fix: 'Write them as {spell_dc}, {spell_attack} or {passive_perception} (or leave them out): the sheet then shows the current number by itself.'
    })
}

// ---------------------------------------------------------------- numbers typed over the worked-out ones

function checkOverrides(s: Sheet, sys: SystemSheet, out: SheetFinding[]): void {
  const keys = Object.keys(s.overrides)
  if (!keys.length) return
  const plain = makeCalc({ values: s.values, overrides: {} }, sys)
  for (const k of keys) {
    const label = sys.computed[k]?.label ?? sys.fields[k]?.label ?? k
    const under = plain.num(k)
    if (under === s.overrides[k]) {
      out.push({ level: 'tidy', text: `${label} is typed over with ${s.overrides[k]}, which is what it works out to anyway.`, fix: `Clear the override on ${k}.` })
      continue
    }
    out.push({
      level: 'check',
      text: `${label} is typed over: ${s.overrides[k]} instead of ${under}. That stays until someone clears it, so it is right only for something lasting (a magic item, a permanent bonus), never for a spell or effect that ends.`,
      fix: `If it comes from a spell or effect, clear the override on ${k} when it ends (override with null).`
    })
  }
}

// ---------------------------------------------------------------- entries with nothing to play them from

function checkBare(s: Sheet, out: SheetFinding[]): void {
  const spells = s.spells.filter((x) => !x.notes?.trim() && !x.damage && !x.save && !x.range && !x.duration).map((x) => x.name)
  if (spells.length) out.push({ level: 'tidy', text: `Spells with no rules on the sheet (no range, duration, save, damage or notes): ${spells.join(', ')}.`, fix: 'Fill them in from the rules (range, duration, save, damage, a line on what it does).' })
  const feats = s.features.filter((f) => !f.text?.trim()).map((f) => f.name)
  if (feats.length) out.push({ level: 'tidy', text: `Features with no text: ${feats.join(', ')}.`, fix: 'Add a line or two on what each does, from the rules.' })
}

// ---------------------------------------------------------------- in words

/** The findings for one sheet, as a short report. */
export function describeFindings(name: string, f: SheetFinding[]): string {
  if (!f.length) return `${name}: nothing found. The sheet matches the rules the app knows.`
  const tag: Record<FindingLevel, string> = { wrong: 'WRONG', check: 'CHECK', tidy: 'TIDY' }
  return [`${name}:`, ...f.map((x) => `- ${tag[x.level]}: ${x.text}${x.fix ? ` Fix: ${x.fix}` : ''}${x.gm ? ' (Only the GM can change this.)' : ''}`)].join('\n')
}

/** A stable key for a finding, so the same one isn't reported twice. */
export const findingKey = (sheetId: string, f: SheetFinding): string => `${sheetId}|${f.level}|${f.text}`

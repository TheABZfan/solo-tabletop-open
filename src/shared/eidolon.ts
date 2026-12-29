/**
 * The Eidolon engine: from the rules (data), the Summoner and the choices made, every number, attack, trait and
 * counter on the Eidolon's sheet. No Node, no DOM: the sheet, the level-up wizard and the GM's tool all use it.
 */
import type { ClassFile } from './classes'
import { ABILITIES, SKILLS, columnAt, columnNumber, skillKey, skillName, ABILITY_NAMES, type Ability } from './classes'
import type { ClassLibrary } from './levelUp'
import { evalFormula, makeCalc, type Action, type Feature, type Resource, type Sheet, type SystemSheet } from './sheet'
import { EIDOLON_SIZES, type Aspect, type EidolonBond, type EidolonForm, type EidolonRecord, type EidolonRules, type EidolonWeapon, type TakenAspect } from './eidolonRules'

export class EidolonError extends Error {}

/** The Summoner as the Eidolon sees it, with the rules that apply. */
export interface EidolonContext {
  cls: ClassFile
  rules: EidolonRules
  /** The Summoner's level in this class, and Charisma modifier. */
  level: number
  chaMod: number
  bond?: EidolonBond
  bondFile?: ClassFile
  masterName?: string
}

export const profAt = (level: number): number => Math.floor((level - 1) / 4) + 2

function step<T>(steps: [number, T][], level: number): T {
  let out = steps[0][1]
  for (const [l, v] of steps) if (level >= l) out = v
  return out
}

/** The class on a sheet that brings an Eidolon, if any. */
export function eidolonClassOf(master: Pick<Sheet, 'classes'>, lib: ClassLibrary): { cls: ClassFile; level: number; subclass?: string } | null {
  for (const c of master.classes ?? []) {
    const cls = lib.get(c.id)
    if (cls?.eidolon) return { cls, level: c.level, ...(c.subclass ? { subclass: c.subclass } : {}) }
  }
  return null
}

/** What the Eidolon's numbers are worked out from. Null when the Summoner or the rules are missing. */
export function eidolonContext(rec: EidolonRecord, master: Sheet | undefined, sys: SystemSheet, lib: ClassLibrary): EidolonContext | null {
  const from = master ? eidolonClassOf(master, lib) : null
  const cls = from?.cls ?? lib.get(rec.classId)
  if (!cls?.eidolon) return null
  const level = from?.level ?? rec.summoner?.level
  if (!level) return null
  const chaMod = from && master ? makeCalc(master, sys).num('cha_mod') : Math.floor(((rec.summoner?.cha ?? 10) - 10) / 2)
  const bondId = from ? from.subclass : rec.summoner?.bond
  const bondFile = bondId && level >= (cls.subclassLevel ?? 3) ? lib.get(bondId) : undefined
  return {
    cls,
    rules: cls.eidolon,
    level,
    chaMod,
    ...(bondFile ? { bondFile, bond: cls.eidolon.bonds[bondFile.id] ?? {} } : {}),
    ...(master ? { masterName: master.name } : {})
  }
}

// ---------------------------------------------------------------- points and choices

export interface EidolonPoints {
  regular: { have: number; used: number }
  utility: { have: number; used: number }
}

const given = (ctx: EidolonContext, id: string): boolean => !!ctx.bond?.given?.includes(id)

export function eidolonPoints(rec: EidolonRecord, ctx: EidolonContext): EidolonPoints {
  const col = (c: string | undefined): number => (c ? columnNumber(columnAt(ctx.cls, c, ctx.level)) : 0)
  const have = { regular: col(ctx.rules.pointsColumn) + (rec.bonus?.regular ?? 0), utility: col(ctx.rules.utilityColumn) + (rec.bonus?.utility ?? 0) }
  let plain = 0
  let util = 0
  for (const t of rec.aspects) {
    const a = ctx.rules.aspects.find((x) => x.id === t.id)
    if (!a || given(ctx, a.id)) continue
    if (a.utility) util += a.points * t.rank
    else plain += a.points * t.rank
  }
  // Utility points pay first; what they can't cover comes from the regular ones.
  const fromUtility = Math.min(util, have.utility)
  return { regular: { have: have.regular, used: plain + util - fromUtility }, utility: { have: have.utility, used: fromUtility } }
}

const formOf = (rec: EidolonRecord, ctx: EidolonContext): EidolonForm | undefined => ctx.rules.forms.find((f) => f.id === rec.form)
const nameOf = (ctx: EidolonContext, id: string): string => ctx.rules.aspects.find((a) => a.id === id)?.name ?? id

/** Why this Eidolon can't have the aspect (points aside), or null. */
export function aspectBar(a: Aspect, rec: EidolonRecord, ctx: EidolonContext): string | null {
  if (given(ctx, a.id)) return ctx.bond?.showGiven ? `Free from ${ctx.bondFile?.name}` : `${ctx.bondFile?.name} covers this already`
  if (a.form && a.form !== rec.form) return `Only for the ${ctx.rules.forms.find((f) => f.id === a.form)?.name ?? a.form} form`
  if (a.level > ctx.level) return `Needs Summoner level ${a.level}`
  const has = (id: string): boolean => rec.aspects.some((t) => t.id === id)
  const missing = a.requires?.find((id) => !has(id))
  if (missing) return `Needs ${nameOf(ctx, missing)}`
  const clash = ctx.rules.aspects.find((x) => x.id !== a.id && has(x.id) && (a.excludes?.includes(x.id) || x.excludes?.includes(a.id)))
  if (clash) return `Can't be combined with ${clash.name}`
  return null
}

const norm = (s: string): string => s.trim().toLowerCase()

/** What can be picked with an aspect (empty: words of your own). */
export function aspectOptions(a: Aspect, rec: EidolonRecord, ctx: EidolonContext): { value: string; label: string }[] {
  const c = a.choose
  if (!c || c.kind === 'text') return []
  if (c.kind === 'list') return (c.from ?? []).map((v) => ({ value: v, label: v }))
  if (c.kind === 'save') return ABILITIES.map((k) => ({ value: k, label: ABILITY_NAMES[k] }))
  if (c.kind === 'proficient-skill') return [...skillsOf(rec, ctx, false).keys()].map((k) => ({ value: k, label: skillName(k) }))
  return SKILLS.map((k) => ({ value: k, label: skillName(k) }))
}

/** Everything that doesn't fit the rules, in words. */
export function eidolonProblems(rec: EidolonRecord, ctx: EidolonContext): string[] {
  const out: string[] = []
  const form = formOf(rec, ctx)
  if (!form) out.push(`The form "${rec.form}" is not in the current Eidolon rules. Choose one of ${ctx.rules.forms.map((f) => f.name).join(', ')}.`)
  else if (!form.skill && !(rec.skill && skillKey(rec.skill.replace(/_/g, ' ')))) out.push(`Choose the skill of the ${form.name} form.`)
  const seen = new Set<string>()
  for (const t of rec.aspects) {
    const a = ctx.rules.aspects.find((x) => x.id === t.id)
    if (!a) {
      out.push(`The aspect "${t.id}" is not in the current Eidolon rules, so it does nothing and costs nothing.`)
      continue
    }
    if (seen.has(a.id)) out.push(`${a.name} is listed twice.`)
    seen.add(a.id)
    const bar = given(ctx, a.id) ? null : aspectBar(a, rec, ctx)
    if (bar) out.push(`${a.name}: ${bar.charAt(0).toLowerCase()}${bar.slice(1)}.`)
    if (t.rank > (a.ranks ?? 1)) out.push(`${a.name} can be taken ${(a.ranks ?? 1) === 1 ? 'only once' : `${a.ranks} times`}.`)
    if (a.choose) {
      const picks = (t.choices ?? []).slice(0, t.rank).filter((x) => x.trim())
      if (picks.length < t.rank) out.push(`${a.name}: choose ${a.choose.label.charAt(0).toLowerCase()}${a.choose.label.slice(1)}.`)
      if (new Set(picks.map(norm)).size !== picks.length) out.push(`${a.name}: choose different ones each time.`)
      const opts = aspectOptions(a, rec, ctx)
      const wrong = opts.length ? picks.find((p) => !opts.some((o) => norm(o.value) === norm(p))) : undefined
      if (wrong) out.push(`${a.name}: ${skillKey(wrong.replace(/_/g, ' ')) ? skillName(wrong) : wrong} can't be picked.`)
    }
  }
  const p = eidolonPoints(rec, ctx)
  if (p.regular.used > p.regular.have) out.push(`Aspects cost ${p.regular.used - p.regular.have} ${p.regular.used - p.regular.have === 1 ? 'point' : 'points'} more than there are.`)
  const w = weaponOf(rec, ctx, form)
  if (w && rec.shield && /two-handed/i.test(w.props ?? '')) out.push(`A ${w.name.toLowerCase()} needs both hands, so it can't be used with a Shield.`)
  return out
}

/** Only additions: every aspect it had is still there, with the same picks (levelling up, or outside a Long Rest). */
export function onlyAdds(before: TakenAspect[], after: TakenAspect[]): boolean {
  return before.every((b) => {
    const a = after.find((x) => x.id === b.id)
    return !!a && a.rank >= b.rank && (b.choices ?? []).every((c, i) => !c || norm(a.choices?.[i] ?? '') === norm(c))
  })
}

// ---------------------------------------------------------------- the numbers

const takenOf = (rec: EidolonRecord, ctx: EidolonContext): { a: Aspect; rank: number; choices: string[] }[] => {
  const out = rec.aspects.flatMap((t) => {
    const a = ctx.rules.aspects.find((x) => x.id === t.id)
    return a && !given(ctx, a.id) ? [{ a, rank: Math.min(t.rank, a.ranks ?? 1), choices: (t.choices ?? []).slice(0, t.rank) }] : []
  })
  if (ctx.bond?.showGiven)
    for (const id of ctx.bond.given ?? []) {
      const a = ctx.rules.aspects.find((x) => x.id === id)
      if (a) out.push({ a, rank: 1, choices: [] })
    }
  return out
}

/** Proficient skills (1) and Expertise (2). */
function skillsOf(rec: EidolonRecord, ctx: EidolonContext, expertise = true): Map<string, 1 | 2> {
  const m = new Map<string, 1 | 2>()
  const add = (s: string | undefined, n: 1 | 2 = 1): void => {
    const k = s ? skillKey(s.replace(/_/g, ' ')) : null
    if (k && (n === 1 ? !m.has(k) : m.has(k))) m.set(k, n)
  }
  const form = formOf(rec, ctx)
  add(form?.skill ?? rec.skill)
  const taken = takenOf(rec, ctx)
  for (const t of taken) {
    t.a.effects?.skills?.forEach((s) => add(s))
    if (t.a.effects?.skill) t.choices.forEach((s) => add(s))
  }
  if (expertise) for (const t of taken) if (t.a.effects?.expertise) t.choices.forEach((s) => add(s, 2))
  return m
}

function weaponOf(rec: EidolonRecord, ctx: EidolonContext, form = formOf(rec, ctx)): EidolonWeapon | undefined {
  return form?.armed && rec.weapon ? ctx.rules.weapons.find((w) => norm(w.name) === norm(rec.weapon!)) : undefined
}

export function eidolonSizes(rec: EidolonRecord, ctx: EidolonContext): string[] {
  const s = new Set<string>(['Medium'])
  if (ctx.rules.largeAt && ctx.level >= ctx.rules.largeAt) s.add('Large')
  if (ctx.bond?.size) s.add(ctx.bond.size)
  for (const t of takenOf(rec, ctx)) if (t.a.effects?.size) s.add(t.a.effects.size)
  const least = ctx.bond?.size ? EIDOLON_SIZES.indexOf(ctx.bond.size) : 0
  return EIDOLON_SIZES.filter((x, i) => s.has(x) && i >= least)
}

const average = (dice: string): number => {
  const m = /^(\d+)d(\d+)$/.exec(dice)
  return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 : 0
}

export interface EidolonNumbers {
  /** Sheet values the rules give. */
  values: Record<string, number | string>
  hpMax: number
  actions: Action[]
  features: Feature[]
  resources: Resource[]
}

/** The sheet's values the rules decide (the rest is the player's). */
export const EIDOLON_VALUES: readonly string[] = [
  'level', ...ABILITIES, 'ac', 'speed', 'size', 'senses', 'passive_bonus', 'spell_ability', 'summoner_mod', ...ABILITIES.map((a) => `${a}_save_prof`), ...SKILLS.map((s) => `prof_${s}`)
]

export function eidolonNumbers(rec: EidolonRecord, ctx: EidolonContext): EidolonNumbers {
  const { rules, level, bond } = ctx
  const form = formOf(rec, ctx)
  if (!form) throw new EidolonError(`The form "${rec.form}" is not in the current Eidolon rules.`)
  const prof = profAt(level)
  const taken = takenOf(rec, ctx)
  const sum = (f: (e: NonNullable<Aspect['effects']>, rank: number) => number | undefined): number => taken.reduce((n, t) => n + (t.a.effects ? (f(t.a.effects, t.rank) ?? 0) : 0), 0)

  // ---- hit points and Armour Class
  const perLevel = rules.hpPerLevel + (form.hpPerLevel ?? 0) + (bond?.hpPerLevel ?? 0) + sum((e, r) => (e.hpPerLevel ?? 0) * r)
  const hpMax = Math.max(1, rules.hpBase + perLevel * level + sum((e, r) => (e.hp ?? 0) * r))
  const shield = !!(form.armed && rec.shield)
  const ac = rules.acBase + prof + (shield ? rules.shieldAc : 0) + sum((e, r) => (e.ac ?? 0) * (shield ? Math.min(r, e.ranksWithShield ?? r) : r))

  // ---- speed, size, senses
  const walk = form.speed.walk + sum((e, r) => (e.walk ?? 0) * r)
  const speeds: [string, number][] = [['', walk]]
  for (const kind of ['burrow', 'climb', 'fly', 'swim'] as const) {
    let v = form.speed[kind] ?? 0
    for (const t of taken) {
      const e = t.a.effects
      if (!e) continue
      if (kind === 'fly' && form.speed.fly && e.flyBonusIfFlying) v += e.flyBonusIfFlying
      else if (e[kind] !== undefined) v = Math.max(v, e[kind] === 'walk' ? walk : (e[kind] as number))
    }
    if (v) speeds.push([kind, v])
  }
  const speed = speeds.map(([k, v]) => `${k ? `${k} ` : ''}${v} ft.${k === 'fly' && form.hover ? ' (hover)' : ''}`).join(', ')
  const sizes = eidolonSizes(rec, ctx)
  const size = rec.size && sizes.includes(rec.size) ? rec.size : sizes.includes('Medium') ? 'Medium' : sizes[0]
  const senses = [`Darkvision ${Math.max(rules.darkvision, ...taken.map((t) => t.a.effects?.darkvision ?? 0))} ft.`, ...taken.flatMap((t) => (t.a.effects?.sense ? [t.a.effects.sense] : []))].join(', ')

  // ---- proficiencies
  const saves = new Set<Ability>([...form.saves, ...(bond?.saves ?? [])])
  if (rules.allSavesAt && level >= rules.allSavesAt) ABILITIES.forEach((a) => saves.add(a))
  for (const t of taken) if (t.a.effects?.save) for (const c of t.choices) if ((ABILITIES as readonly string[]).includes(norm(c))) saves.add(norm(c) as Ability)
  const skills = skillsOf(rec, ctx)

  const values: EidolonNumbers['values'] = {
    level,
    str: form.str,
    dex: form.dex,
    con: form.con,
    int: rules.int,
    wis: rules.wis,
    cha: rules.cha,
    ac,
    speed,
    size,
    senses,
    passive_bonus: sum((e) => (e.passive ?? 0) + (e.passiveAdvantage ? 5 : 0)),
    // Attacks and save DCs use the Summoner's Charisma: spell_mod reads summoner_mod.
    spell_ability: 'summoner',
    summoner_mod: ctx.chaMod
  }
  for (const a of ABILITIES) values[`${a}_save_prof`] = saves.has(a) ? 1 : 0
  for (const s of SKILLS) values[`prof_${s}`] = skills.get(s) ?? 0

  // ---- counters
  const resources: Resource[] = []
  const calcProf = (max: number | string): number => {
    if (typeof max === 'number') return max
    if (max === 'prof') return prof
    try {
      return Math.max(0, evalFormula(max, { num: (n) => (n === 'prof' ? prof : n === 'level' ? level : n === 'spell_mod' ? ctx.chaMod : 0), text: () => '', overridden: () => false, problems: [] }))
    } catch {
      return 0
    }
  }
  const counter = (id: string, name: string, u: { max: number | string; reset: 'short' | 'long' }): string => {
    const max = calcProf(u.max)
    resources.push({ id: `e-${id}`, name, current: max, max, reset: u.reset, kind: 'feature', auto: true })
    return `e-${id}`
  }

  // ---- attacks
  const actions: Action[] = []
  const reach = sum((e, r) => (e.reach ?? 0) * r) + (size === 'Huge' || size === 'Gargantuan' ? sum((e) => e.reachIfHuge) : 0)
  const die = step(rules.dice, level)
  const chosenType = taken.find((t) => t.a.effects?.damageType && t.choices[0])?.choices[0].toLowerCase()
  const anyPhysical = !chosenType && taken.some((t) => t.a.effects?.physicalChoice)
  const twice = rules.attacksTwiceAt !== undefined && level >= rules.attacksTwiceAt
  const often = [twice ? 'Two attacks when commanded to Attack.' : '', twice && bond?.riddenAttacks ? 'Only one while you ride it, unless a bond feature says otherwise.' : ''].filter(Boolean).join(' ')
  const typeText = (t: string): string => chosenType ?? (anyPhysical ? 'bludgeoning, piercing or slashing' : t)
  const strike = (id: string, w: EidolonWeapon, offhand: boolean): void => {
    const best = average(w.dice) >= average(die) ? w.dice : die
    const melee = /^\d+ ft\./.test(w.range) && !/ammunition/i.test(w.props ?? '') && Number.parseInt(w.range, 10) <= 10
    const range = melee && reach ? w.range.replace(/^\d+/, (n) => String(Number(n) + reach)) : w.range
    const mastery = taken.some((t) => t.a.choose?.label === 'Weapon' && t.choices.some((c) => norm(c) === norm(w.name))) ? w.mastery : undefined
    actions.push({
      id,
      name: w.name,
      kind: melee ? 'melee' : 'ranged',
      attack: 'spell_attack',
      damage: offhand ? `${best}${ctx.chaMod < 0 ? '+{spell_mod}' : ''}` : `${best}+{spell_mod}`,
      damageType: typeText(w.type).slice(0, 30),
      range: range.slice(0, 40),
      notes: [w.props ? `${w.props}.` : '', mastery ? `Mastery: ${mastery}.` : '', offhand ? 'Bonus Action, after attacking with its other Light weapon.' : often].filter(Boolean).join(' ') || undefined,
      auto: true
    })
  }
  const weapon = weaponOf(rec, ctx, form)
  if (weapon) strike('e-weapon', weapon, false)
  if (form.armed)
    for (const t of taken) {
      const second = t.a.effects?.offhand ? ctx.rules.weapons.find((w) => norm(w.name) === norm(t.choices[0] ?? '')) : undefined
      if (second) strike('e-offhand', second, true)
    }
  strike('e-natural', { name: rec.attackName ?? form.attack ?? 'Natural weapon', dice: die, type: form.damageType, range: `${5 + (form.reach ?? 0)} ft.` }, false)

  // ---- traits, aspects and bond features
  const features: Feature[] = []
  const feature = (id: string, name: string, source: string, text: string, more: Partial<Feature> = {}): void => {
    features.push({ id: `e-${id}`, name: name.slice(0, 80), source: source.slice(0, 60), kind: 'trait', text: text.slice(0, 4000), auto: true, ...more })
  }
  for (const t of form.traits) feature(`form-${slug(t.name)}`, t.name, `${form.name} form`, t.text)
  for (const { a, rank, choices } of taken) {
    const uses = a.uses ? counter(a.id, a.name, a.uses) : undefined
    const picked = choices.map((c) => (a.choose?.kind === 'save' ? (ABILITY_NAMES[norm(c) as Ability] ?? c) : a.choose?.kind === 'skill' || a.choose?.kind === 'proficient-skill' ? skillName(c) : c)).filter(Boolean)
    feature(a.id, `${a.name}${rank > 1 ? ` ×${rank}` : ''}${picked.length ? ` (${picked.join(', ')})` : ''}`, given(ctx, a.id) ? `Free from ${ctx.bondFile?.name}` : a.utility ? 'Utility aspect' : 'Aspect', plain(a.text), uses ? { uses } : {})
    const act = a.effects?.action
    if (act)
      actions.push({
        id: `e-${a.id}`,
        name: act.name,
        kind: 'other',
        ...(act.damage ? { damage: step(act.damage, level) } : {}),
        ...(choices[0] ? { damageType: choices[0].toLowerCase() } : {}),
        ...(act.range ? { range: act.range } : {}),
        ...(act.save ? { notes: `${act.save} save DC {spell_dc}, half damage on a success.` } : {}),
        ...(uses ? { uses } : {}),
        auto: true
      })
  }
  if (ctx.bondFile) {
    for (const t of bond?.traits ?? []) {
      const fill = t.byLevel ? step(t.byLevel, level) : {}
      feature(`bond-${slug(t.name)}`, t.name, ctx.bondFile.name, t.text.replace(/\{(\w+)\}/g, (m, k: string) => fill[k] ?? m), t.kind ? { kind: t.kind } : {})
    }
    const uses = (bond?.uses ?? []).filter((u) => u.level <= level)
    const ids = new Map<string, string>()
    for (const u of uses) ids.set(u.feature ?? u.name, counter(`bond-${slug(u.name)}`, u.name, u))
    for (let l = 1; l <= level; l++)
      for (const f of ctx.bondFile.levels[String(l)] ?? []) {
        if (f.marker || bond?.replace?.includes(f.name)) continue
        const u = ids.get(f.name)
        feature(`bond-${slug(f.name)}`, f.name, `${ctx.bondFile.name} ${l}`, f.text ?? f.page ?? '', u ? { uses: u } : {})
      }
  }
  for (const t of rules.traits) feature(`base-${slug(t.name)}`, t.name, 'Eidolon', t.text)
  return { values, hpMax, actions, features, resources }
}

const slug = (s: string): string => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
const plain = (s: string): string => s.replace(/\*\*/g, '')

/** "Level 4 Humanoid Eidolon · Bond of the Bulwark". */
export function eidolonSubtitle(rec: EidolonRecord, ctx: EidolonContext): string {
  return [`Level ${ctx.level} ${formOf(rec, ctx)?.name ?? rec.form} Eidolon`, ctx.bondFile?.name].filter(Boolean).join(' · ').slice(0, 120)
}

/** The Eidolon's sheet with every number the rules decide worked out again. The player's own entries stay. */
export function followEidolon(sheet: Sheet, ctx: EidolonContext): Sheet {
  const rec = sheet.eidolon
  if (!rec) return sheet
  if (!formOf(rec, ctx)) return sheet
  const n = eidolonNumbers(rec, ctx)
  // A number typed over by hand that the rules now give anyway is no longer typed.
  const typed = Object.fromEntries(Object.entries(rec.typed ?? {}).filter(([k, v]) => v !== (k === 'hp.max' ? n.hpMax : n.values[k])))
  const values = { ...sheet.values, ...n.values }
  for (const [k, v] of Object.entries(typed)) if (k !== 'hp.max') values[k] = v
  const s: Sheet = { ...sheet, values }
  if (!sheet.subtitle || /\bEidolon\b/i.test(sheet.subtitle)) s.subtitle = eidolonSubtitle(rec, ctx)

  // ---- hit points: a higher maximum adds the difference, unless it has fallen
  const max = typeof typed['hp.max'] === 'number' ? typed['hp.max'] : n.hpMax
  const current = max > sheet.hp.max && sheet.hp.current > 0 ? sheet.hp.current + max - sheet.hp.max : sheet.hp.current
  s.hp = { ...sheet.hp, max, current: Math.min(max, current) }

  // ---- counters: what was spent stays spent, also for an aspect lost and taken again
  const spent = { ...rec.spent }
  for (const r of sheet.resources) if (r.auto && !n.resources.some((x) => x.id === r.id) && r.current < r.max) spent[r.id] = { used: r.max - r.current, reset: r.reset === 'short' ? 'short' : 'long' }
  const resources = n.resources.map((r) => {
    const old = sheet.resources.find((x) => x.auto && x.id === r.id)
    const used = old ? old.max - old.current : (spent[r.id]?.used ?? 0)
    delete spent[r.id]
    return { ...r, current: Math.max(0, r.max - used) }
  })
  s.resources = [...resources, ...sheet.resources.filter((r) => !r.auto)]
  const { spent: _s, typed: _t, ...rest } = rec
  s.eidolon = { ...rest, ...(Object.keys(spent).length ? { spent } : {}), ...(Object.keys(typed).length ? { typed } : {}) }

  // ---- attacks keep the animation chosen for them
  const actions = n.actions.map((a) => {
    const old = sheet.actions.find((x) => x.auto && x.id === a.id && x.name === a.name)
    return old?.effect !== undefined ? { ...a, effect: old.effect } : a
  })
  s.actions = [...actions.map(clean), ...sheet.actions.filter((a) => !a.auto)]
  s.features = [...n.features.map(clean), ...sheet.features.filter((f) => !f.auto)]
  return s
}

/** Without undefined entries, so that a sheet read back from its file is the same. */
const clean = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T

// ---------------------------------------------------------------- what the picker shows

export interface AspectView {
  id: string
  name: string
  group: string
  text: string
  points: number
  level: number
  utility: boolean
  ranks: number
  /** Ranks taken now (in the draft), and in the sheet as it stands. */
  rank: number
  had: number
  choices: string[]
  choose?: { label: string; options: { value: string; label: string }[] }
  /** Why it can't be taken (a first or another rank). */
  bar?: string
}

export interface EidolonView {
  sheetId: string
  name: string
  masterName?: string
  className: string
  level: number
  form: string
  forms: { id: string; name: string; summary: string; anySkill: boolean; armed: boolean }[]
  bond?: string
  unlocked: boolean
  draft: EidolonRecord
  points: EidolonPoints
  aspects: AspectView[]
  sizes: string[]
  weapons: { name: string; about: string }[]
  problems: string[]
  /** Numbers that the draft changes (before and after), or every main number when nothing changed. */
  stats: { label: string; before: string; after: string }[]
}

/** The set-up page. */
export interface EidolonSetupView extends EidolonView {
  /** The hand-written sheet it is made from, if there is one. */
  from?: { id: string; name: string; numbers: { label: string; value: string }[] }
}

const signed = (n: number): string => (n >= 0 ? `+${n}` : String(n))

/** The main numbers of an Eidolon in words, for comparing. */
export function eidolonStats(rec: EidolonRecord, ctx: EidolonContext): [string, string][] {
  const n = eidolonNumbers(rec, ctx)
  const v = n.values
  const prof = profAt(ctx.level)
  const mod = (a: Ability): number => Math.floor((Number(v[a]) - 10) / 2)
  const main = n.actions[0]
  const saves = ABILITIES.filter((a) => v[`${a}_save_prof`]).map((a) => `${ABILITY_NAMES[a].slice(0, 3)} ${signed(mod(a) + prof)}`)
  const typed = rec.typed ?? {}
  return [
    ['Max HP', String(typed['hp.max'] ?? n.hpMax)],
    ['AC', String(typed.ac ?? v.ac)],
    ['Attack', signed(prof + ctx.chaMod)],
    ['Damage', `${main.damage?.replace('+{spell_mod}', ctx.chaMod ? signed(ctx.chaMod) : '')} ${main.damageType}`],
    ['Attacks', ctx.rules.attacksTwiceAt && ctx.level >= ctx.rules.attacksTwiceAt ? '2' : '1'],
    ['Save DC', String(8 + prof + ctx.chaMod)],
    ['Speed', String(typed.speed ?? v.speed)],
    ['Size', String(v.size)],
    ['Saves', saves.join(', ')],
    ['Senses', String(typed.senses ?? v.senses)],
    ['Skills', SKILLS.filter((s) => v[`prof_${s}`]).map((s) => `${skillName(s)}${v[`prof_${s}`] === 2 ? ' (Expertise)' : ''}`).join(', ') || 'none']
  ]
}

export function eidolonView(
  sheet: { id: string; name: string; eidolon?: EidolonRecord },
  draft: EidolonRecord,
  ctx: EidolonContext,
  /** The Summoner before this change (levelling up), when it differs. */
  was: EidolonContext = ctx
): EidolonView {
  const before = sheet.eidolon
  const points = eidolonPoints(draft, ctx)
  const left = { regular: points.regular.have - points.regular.used, utility: points.utility.have - points.utility.used }
  const after = formOf(draft, ctx) ? eidolonStats(draft, ctx) : []
  const old = before && formOf(before, was) ? new Map(eidolonStats(before, was)) : null
  return {
    sheetId: sheet.id,
    name: sheet.name,
    ...(ctx.masterName ? { masterName: ctx.masterName } : {}),
    className: ctx.cls.name,
    level: ctx.level,
    form: draft.form,
    forms: ctx.rules.forms.map((f) => ({
      id: f.id,
      name: f.name,
      summary: `Str ${f.str}, Dex ${f.dex}, Con ${f.con} · ${f.speed.walk} ft.${f.speed.fly ? `, fly ${f.speed.fly} ft.` : ''}${f.speed.climb ? `, climb ${f.speed.climb} ft.` : ''}${f.speed.swim ? `, swim ${f.speed.swim} ft.` : ''} · ${f.traits.map((t) => t.name).join(', ')}`,
      anySkill: !f.skill,
      armed: !!f.armed
    })),
    ...(ctx.bondFile ? { bond: ctx.bondFile.name } : {}),
    unlocked: !!before?.unlocked,
    draft,
    points,
    aspects: ctx.rules.aspects.map((a) => {
      const t = draft.aspects.find((x) => x.id === a.id)
      const rank = t?.rank ?? 0
      let bar = aspectBar(a, draft, ctx)
      if (!bar && rank >= (a.ranks ?? 1)) bar = 'Taken'
      if (!bar && a.points > left.regular + (a.utility ? left.utility : 0)) bar = 'Not enough points'
      return {
        id: a.id,
        name: a.name,
        group: a.group,
        text: plain(a.text),
        points: a.points,
        level: a.level,
        utility: !!a.utility,
        ranks: a.ranks ?? 1,
        rank,
        had: before?.aspects.find((x) => x.id === a.id)?.rank ?? 0,
        choices: t?.choices ?? [],
        ...(a.choose ? { choose: { label: a.choose.label, options: aspectOptions(a, draft, ctx) } } : {}),
        ...(bar ? { bar } : {})
      }
    }),
    sizes: eidolonSizes(draft, ctx),
    weapons: formOf(draft, ctx)?.armed ? ctx.rules.weapons.map((w) => ({ name: w.name, about: `${w.dice} ${w.type}${w.props ? ` · ${w.props}` : ''}` })) : [],
    problems: eidolonProblems(draft, ctx),
    stats: after.map(([label, a]) => ({ label, before: old?.get(label) ?? a, after: a }))
  }
}

/** What changed between two sets of aspects, in words. */
export function aspectChanges(before: TakenAspect[], after: TakenAspect[], ctx: EidolonContext): string[] {
  const out: string[] = []
  const show = (t: TakenAspect): string => `${nameOf(ctx, t.id)}${t.rank > 1 ? ` ×${t.rank}` : ''}${t.choices?.some(Boolean) ? ` (${t.choices.filter(Boolean).map((c) => (skillKey(c.replace(/_/g, ' ')) ? skillName(c) : (ABILITY_NAMES[c as Ability] ?? c))).join(', ')})` : ''}`
  for (const a of after) {
    const b = before.find((x) => x.id === a.id)
    if (!b) out.push(`new aspect ${show(a)}`)
    else if (show(a) !== show(b)) out.push(`${show(b)} → ${show(a)}`)
  }
  for (const b of before) if (!after.some((x) => x.id === b.id)) out.push(`gave up ${show(b)}`)
  return out
}

// ---------------------------------------------------------------- bringing in a sheet written by hand

/** A first record for a sheet written by hand: the form from its subtitle, aspects by name in its features. The player checks it. */
export function guessEidolon(sheet: Sheet, master: Sheet | undefined, ctx: EidolonContext): { rec: EidolonRecord; used: string[] } {
  const text = `${sheet.subtitle ?? ''} ${master?.subtitle ?? ''}`
  const form = ctx.rules.forms.find((f) => new RegExp(`\\b${f.name}\\b`, 'i').test(text)) ?? ctx.rules.forms.find((f) => ['str', 'dex', 'con'].every((k) => Number(sheet.values[k]) === f[k as 'str'])) ?? ctx.rules.forms[0]
  const used: string[] = []
  const aspects: TakenAspect[] = []
  const words = (s: string): string => ` ${s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `
  for (const f of sheet.features) {
    const hits = ctx.rules.aspects.filter((a) => words(f.name).includes(words(a.name)) && (!a.form || a.form === form.id) && !given(ctx, a.id))
    const ofBond = ctx.bond?.traits?.some((t) => words(t.name) === words(f.name)) || Object.values(ctx.bondFile?.levels ?? {}).some((l) => l.some((x) => words(x.name) === words(f.name)))
    const ofBase = [...ctx.rules.traits, ...form.traits].some((t) => words(t.name) === words(f.name))
    if (hits.length || ofBond || ofBase) used.push(f.id)
    for (const a of hits) {
      const twice = (a.ranks ?? 1) > 1 && /(×|x)\s*2|\btwo ranks\b|\btwice\b/i.test(`${f.name} ${f.text ?? ''}`)
      if (!aspects.some((t) => t.id === a.id)) aspects.push({ id: a.id, rank: twice ? 2 : 1 })
    }
  }
  const skill = form.skill ? undefined : SKILLS.find((s) => Number(sheet.values[`prof_${s}`] ?? 0) >= 1)
  const gear = [...sheet.actions.map((a) => a.name), ...sheet.inventory.map((i) => i.name)]
  const weapon = form.armed ? gear.flatMap((g) => ctx.rules.weapons.filter((w) => words(g).includes(words(w.name)))).sort((a, b) => b.name.length - a.name.length)[0] : undefined
  const shield = form.armed && sheet.inventory.some((i) => /\bshield\b/i.test(i.name))
  if (form.armed) for (const a of sheet.actions) if (weapon && words(a.name).includes(words(weapon.name))) used.push(`action:${a.id}`)
  return {
    rec: {
      ...(master ? { master: master.id } : {}),
      classId: ctx.cls.id,
      form: form.id,
      ...(skill ? { skill } : {}),
      aspects,
      ...(weapon ? { weapon: weapon.name } : {}),
      ...(shield ? { shield: true } : {})
    },
    used
  }
}
